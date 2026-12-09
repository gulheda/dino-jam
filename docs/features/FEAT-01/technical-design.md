# FEAT-01 · Kimlik ve yetki — teknik tasarım

Tarih: 2026-12-09 · Skill: detailed-design · Modüller: 01, 22 · Ekranlar: SCR-04, SCR-30 · AT: AT-05, AT-07

## 1. Kapsam

| Kimlik | Bu özellikte karşılanan kısım |
| --- | --- |
| FR-01.1 | Etkinlik bazlı çoklu rol ataması (admin / kendi etkinliğinin organizatörü atar) |
| FR-01.2 | Oturumdaki kişiden `Actor` üretimi; `listApplications` ile etkinlik bazlı 403 (AT-07) |
| FR-01.3 | Aktif/pasif; pasif kullanıcı giriş yapamaz, oturumları düşer |
| FR-01.4 | Şifre değiştirme, şifre sıfırlama isteği ve sıfırlama |
| FR-01.5 | Rol değiştir ("karakter seç"): oturumda aktif etkinlik + rol |
| FR-05.5 | İlk girişte zorunlu şifre değişikliği (`must_change_password`) |
| NFR-SEC.1–3 | Argon2id, güvenli çerez, hız sınırı + geçici kilit, tek kullanımlık süreli belirteç |

Kapsam dışı: kabul sonrası hesap oluşturma ve davet e-postası (FEAT-05 bu özelliğin `issueOneTimeToken` fonksiyonunu kullanır), oyuncu paneli içeriği (FEAT-19).

## 2. Veri

| Tablo | Alanlar | Kısıtlar |
| --- | --- | --- |
| `sessions` | `id uuid`, `user_id`, `token_hash text`, `active_event_id uuid null`, `active_role role null`, `created_at`, `expires_at`, `last_seen_at` | `UNIQUE(token_hash)`, FK users ON DELETE CASCADE |
| `one_time_tokens` | `id`, `user_id`, `purpose ('activation' \| 'password_reset')`, `token_hash`, `expires_at`, `used_at null`, `created_at` | `UNIQUE(token_hash)` |
| `auth_throttle` | `key text PK` (küçük harf e-posta), `failures int`, `window_started_at`, `locked_until null` | — |
| `email_outbox` | `id`, `to_address`, `template`, `payload jsonb`, `status ('pending' \| 'sent' \| 'failed')`, `attempts int`, `last_error`, `created_at`, `sent_at` | FEAT-05 genişletir |

`users` değişmez (`password_hash`, `is_active`, `must_change_password` zaten var).

Belirteçler (oturum ve tek kullanımlık) 32 bayt rastgele, istemciye base64url; veritabanında yalnızca SHA-256 özeti tutulur. Veritabanı sızsa bile belirteçler kullanılamaz.

## 3. Servis sözleşmeleri

| Fonksiyon | Girdi | Çıktı / hata | Yetki |
| --- | --- | --- | --- |
| `hashPassword`, `verifyPassword` | parola | özet / bool | — (Argon2id m=19 MiB, t=2, p=1 — OWASP) |
| `passwordPolicy` (Zod) | parola | ≥10 karakter, harf + rakam | — |
| `login(db, {email, password}, meta)` | Zod | `{ token, mustChangePassword }` / `AuthError 401` (genel mesaj) / `LockedError 429` | oturumsuz |
| `getSession(db, token)` | ham belirteç | `{ user, session, actor }` / null (süresi dolmuş, pasif kullanıcı) | — |
| `logout(db, token)` | — | void | — |
| `issueOneTimeToken(db, userId, purpose, ttlMs)` | — | ham belirteç (yalnızca bir kez döner) | servis içi |
| `consumeOneTimeToken(db, raw, purpose, newPassword)` | Zod | `{ token }` (yeni oturum) / `InvalidTokenError 410` | oturumsuz |
| `requestPasswordReset(db, email)` | Zod | her zaman başarı (kullanıcı varlığı sızdırılmaz); varsa outbox'a e-posta | oturumsuz |
| `changePassword(db, actor, sessionId, {current, next})` | Zod | void; diğer oturumlar düşer, `must_change_password=false` / `AuthError` | kendi hesabı |
| `switchRole(db, actor, sessionId, {eventId, role})` | Zod | void / `ForbiddenError` (atama yoksa) | kendi atamaları |
| `setUserActive(db, actor, userId, active)` | — | void; pasifte tüm oturumlar düşer | `system.manage` |
| `assignRole(db, actor, {userId, eventId, role})` | Zod | void / `ConflictError` (zaten var) | `system.manage` veya o etkinlikte `event.manage` (organizer/admin rolü atanamaz) |
| `listUsers(db, actor)` | — | kişisel veri içermeyen liste | `system.manage` |
| `listApplications(db, actor, eventId)` | — | başvurular / `ForbiddenError` | `application.read` + etkinlik (AT-07) |

`consumeOneTimeToken` tek ifadeyle tüketir: `UPDATE one_time_tokens SET used_at = now() WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now() RETURNING user_id`. Satır dönmezse belirteç geçersizdir. Bu sayede eş zamanlı iki kullanımda yalnızca biri kazanır (AT-05).

## 4. Sunum katmanı (server action + sayfalar)

| Route | Ekran | Action | Sonuç |
| --- | --- | --- | --- |
| `/giris` | SCR-04 | `loginAction` | 303 → `/panel` veya `/sifre-degistir` |
| `/sifremi-unuttum` | SCR-04 | `requestResetAction` | aynı genel mesaj |
| `/sifre-sifirla?t=` | SCR-04 | `resetAction` | yeni oturum → `/panel` |
| `/aktivasyon?t=` | SCR-04 | `activateAction` | yeni oturum → `/panel` |
| `/sifre-degistir` | SCR-04 | `changePasswordAction` | → `/panel` |
| `/panel` | SCR-07 iskeleti | `switchRoleAction`, `logoutAction` | — |
| `/yonetim/kullanicilar` | SCR-30 | `setActiveAction`, `assignRoleAction` | yalnızca admin, değilse 404 |

Çerez: `dj_session`, HttpOnly, SameSite=Lax, Path=/, üretimde Secure, 7 gün. CSRF: durum değiştiren tüm işlemler server action'dır. Next.js server action'larda Origin/Host karşılaştırması yapar; SameSite=Lax ile birlikte ek belirteç gerekmez (ADR'ye not).

`requireUser()` yardımcısı (`src/server/auth/current.ts`): çerezden oturumu okur, yoksa `/giris`'e yönlendirir, `must_change_password` ise `/sifre-degistir`'e zorlar.

## 5. Eş zamanlılık

- Tek kullanımlık belirteç: koşullu `UPDATE … RETURNING` (kilit gerekmez, atomik).
- Hız sınırı sayacı: `INSERT … ON CONFLICT (key) DO UPDATE` ile atomik artış.

## 6. Dış servis

Şifre sıfırlama e-postası istek içinde gönderilmez, `email_outbox`'a yazılır (gönderici işçi FEAT-05). Geliştirmede `/dev/posta` sayfası outbox'ı gösterir (yalnızca `NODE_ENV !== "production"`).

## 7. Denetim kaydı

`auth.login_failed_locked`, `auth.password_changed`, `auth.password_reset`, `user.activated`, `user.deactivated`, `role.assigned`, `role.switched`. Kişisel veri (e-posta, parola) loga yazılmaz; yalnızca kullanıcı kimliği.

## 8. Hız sınırı kuralı

E-posta anahtarı başına 15 dakikalık pencerede 5 başarısız deneme → 15 dakika kilit. Kilitliyken doğru parola da reddedilir (429, "Çok fazla deneme"). Başarılı girişte sayaç sıfırlanır. Değerler `src/server/auth/policy.ts` içinde sabit; FEAT-03 yapılandırma merkezine taşınacak.
