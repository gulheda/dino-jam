# FEAT-27 Teknik tasarım: belge şablonu, çalışma alanı ve ekip görevleri, depolama kotası ve saklama süresi

## 1. Kapsam

Ödev metnindeki üç eksik:
- **Madde 16:** etkinliğe özel belge şablonu ve ön izleme.
- **Madde 17:** çalışma alanı (salon, laboratuvar) tahsisi ve ekip içi görev dağıtımı.
- **Madde 24:** depolama kotası, saklama süresi ve otomatik silme (KVKK).

Yeni gereksinimler: FR-16.3, FR-17.2, FR-17.3, FR-21.1, FR-21.2 ve FR-21.3.

## 2. Veri (migrasyon 0022)

- **`certificates.body`:** belgenin cümlesi, tanımlama anında şablondan üretilir ve dondurulur. Boşsa eski varsayılan cümle kullanılır.
- **`workspaces (event_id, name, capacity, note, position)`:**
  - (event_id, name) benzersizdir;
  - `capacity` boş bırakılabilir; doluysa 0'dan büyük olmalıdır.
- **`teams.workspace_id`:** `workspaces` tablosuna FK, alan silinince `set null`.
- **`staff_tasks`:**
  - alanlar: `event_id`, `title`, `note`, `assignee_id`, `status`, `due_at`, `created_by` ve zaman damgaları;
  - `status` için `task_status` enum'u kullanılır: `todo`, `doing`, `done`.
- **Etkinlik ayarları:**
  - `certificates` bölümüne tür başına `*Title` (en çok 60 karakter) ve `*Text` (en çok 400 karakter) eklenir;
  - yeni `storage` bölümü:
    - `mediaQuotaMb`: 10–5000, varsayılan 200;
    - `gameQuotaMb`: 10–5000, varsayılan 300;
    - `transcriptRetentionDays`: 30–1825, varsayılan 365;
    - `mediaRetentionDays`: 1–365, varsayılan 30.

## 3. Servis sözleşmeleri

**Belge şablonu (`certificates.ts`, `lib/certificates.ts`)**
- Yer tutucular: `{etkinlik}` ve `{detay}`. Bilinmeyen bir yer tutucu ayar kaydında `ValidationError` verir.
- `applyTemplate(rule, kind, eventName, detail) → {title, body}`: boş şablon alanı varsayılan metne düşer.
- `certificatePreviewPdf(db, actor, eventId, kind, origin)`:
  - `event.manage` ister;
  - örnek ad kullanır, belge numarası "ÖRNEK" olur;
  - veritabanına yazmaz.

**Operasyon (`operations.ts`); yazma işlemleri `event.manage` ister ve arşivlenmiş etkinlikte salt okunurdur:**
- `addWorkspace`, `deleteWorkspace`.
- `assignWorkspace(teamId, workspaceId|null)`: takım ve alan satırları `FOR UPDATE` ile kilitlenir. Kapasite doluysa `ConflictError("X dolu")` verir.
- `autoAssignWorkspaces → {placed, left}`: yeri olmayan takımları sırayla boş kapasiteye yerleştirir.
- `teamWorkspace(teamId)`: takım üssünde gösterilir. Erişim kontrolünü önce `getTeamSpace` yapar.
- `createStaffTask`:
  - atanan kişinin bu etkinlikte organizer, instructor, assistant_instructor ya da jury rolü olmalı;
  - `dueAt` İstanbul saati (+03:00) olarak okunur.
- `setStaffTaskStatus`: yalnızca organizatör ya da atanan kişi değiştirebilir.
- `deleteStaffTask`.
- `myStaffTasks(actor)`: kişinin arşivlenmemiş etkinliklerdeki görevleri. Bitmemişler önce, sonra son tarihe göre sıralanır.
- `operationsBoard`: sekmenin tüm verisi; `event.manage` ister.

**Kota ve saklama**
- `assertMediaQuota(eventId, userId, adding)`:
  - kişinin etkinlikteki toplam medyasına bakar;
  - `uploadMedia` içinde dosya yazılmadan önce çağrılır;
  - aşılırsa `ConflictError` verir.
- `assertGameQuota(eventId, teamId, adding)`:
  - takımın sürüm dosyaları ile oyun görsel ve videolarının toplamına bakar;
  - `saveVersion` (bağlantı dışı yüklemeler) ve `addGameMedia` içinde çağrılır.
- `storageUsage(eventId)`: transkript, medya ve oyun toplamları; oyun kullanımı takım bazında yüzde olarak.
- `purgeExpiredData(store, now)`, her etkinlik için:
  - jam bitişi (yoksa başvuru kapanışı) + `transcriptRetentionDays` geçtiyse transkriptler silinir:
    - `transcript_file_id` alanı boşaltılır;
    - `files` satırı ve dosyanın kendisi silinir.
  - `rejected` ya da `hidden` durumundaki ve üzerinden `mediaRetentionDays` geçmiş medya silinir.
- `publicStoragePolicy()`: herkese açık politika sayfası için varsayılan değerler.

## 4. Route ve action'lar

- Sayfa `/yonetim/etkinlikler/[id]/operasyon`: Operasyon sekmesi.
- Sayfa `/veri-politikasi`: herkese açık saklama politikası.
- Route `/yonetim/etkinlikler/[id]/sertifika-onizleme?tur=`:
  - 200 `application/pdf`;
  - giriş yapılmamışsa 401;
  - yetki yoksa 404.
- `actions/operations.ts`: alan ekle, sil, ata, otomatik ata; görev ekle, durum değiştir, sil. Görev durumu `/panel` sayfasından da değiştirilebilir.

## 5. Eş zamanlılık

- Kapasiteli alana atama, satır kilidiyle tek işlem içinde yapılır.
- Otomatik yerleştirme alanları kilitler.

## 6. Arka plan

- `jobs-runner` sertifika işinden sonra `purgeExpiredData` çağırır.
- Dosya silme hatası yutulur. Veritabanı satırı silindiği için dosya bir daha erişilemez.

## 7. Denetim kaydı

Olaylar:
- `workspace.created`, `workspace.deleted`;
- `team.workspace_assigned`, `team.workspace_auto`;
- `staff_task.created`, `staff_task.status`, `staff_task.deleted`;
- `retention.purged`: yalnızca sayıları içerir (`{transcripts, media}`); ad, numara ya da e-posta içermez.
