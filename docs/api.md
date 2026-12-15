# DINO JAM: API dokümanı

DINO JAM'in çoğu yazma işlemi Next.js **server action**'larıyla yapılır; ayrı bir REST API yoktur. Dosya, rapor ve PDF gibi ikili çıktılar **route handler**'larla sunulur. İki tür de aynı servis katmanını (`src/server/services`) ve aynı `can()` kontrolünü kullanır.

## Ortak kurallar

- **Kimlik:** sunucu tarafı oturum çerezi (HttpOnly, SameSite=Lax, üretimde Secure; ömrü 7 gün). API anahtarı yok.
- **Hata eşlemesi** (`src/server/errors.ts`):
  - `ValidationError`: 422; formda alan bazlı mesaj olarak döner;
  - `ForbiddenError`: 403;
  - `NotFoundError`: 404;
  - `ConflictError`: 409;
  - ayrıca oturum yoksa 401.
- **Sayfalar:** yetkisiz kaynakta sayfa 404 gösterir (`orNotFound`), kaynağın varlığı sızmaz.
- **Kişisel veri:** kişisel veri içeren yanıtlar `Cache-Control: private, no-store` ile döner.
- **Dosya indirmeleri:** `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` ve `sandbox` CSP ile döner.
- **Girdi doğrulama:** tüm girdiler zod ile doğrulanır. Kimlikler UUID biçiminde değilse 404 döner.

## Route handler'lar

| Yöntem ve yol | Ne döner | Kim erişir | Durum kodları |
| --- | --- | --- | --- |
| `GET /api/health` | `{ok, db}`; sürüm bilgisi yok | herkes | 200, 503 |
| `GET /api/dosyalar/[id]` | Transkript PDF | başvuru sahibi, organizatör, admin (AT-06) | 200, 401, 403, 404 |
| `GET /api/etkinlikler/[id]/aday-listesi` | Asil/yedek listesi CSV (FR-04.5) | `application.read` | 200, 401, 403, 404 |
| `GET /api/etkinlikler/[id]/hakedis` | Hakediş CSV (FR-07) | `payout.read` | 200, 401, 403, 404 |
| `GET /api/etkinlikler/[id]/jam` | Jam durumu, geri sayım; tema yalnızca açıklama anı geçtiyse (AT-11) | herkes | 200, 404 |
| `GET /api/etkinlikler/[id]/rapor?format=csv\|xlsx\|pdf` | Etkinlik raporu (FR-19.1), kişisel veri yok | `event.manage` | 200, 400, 401, 403, 404 |
| `GET /api/raporlar?format=csv\|xlsx\|pdf` | Yıllar arası rapor | yönetilen etkinlikler | 200, 400, 401 |
| `GET /api/materyal/[id]` | Eğitim materyali | etkinlik üyesi | 200, 401, 404 |
| `GET /api/medya?etkinlik=slug` | Canlı duvar akışı: yalnızca onaylı ve herkese açık; kişi bilgisi yok | herkes | 200, 404 |
| `GET /api/medya/[id]` | Medya dosyası; onaylı ve herkese açıksa kısa süre önbelleğe alınır | görme kuralına göre (FR-15.2) | 200, 404 |
| `GET /api/oyun-medya/[id]` | Oyun kapağı, ekran görüntüsü, video | yayındaysa herkes; değilse takım, organizatör, jüri | 200, 404 |
| `GET /oyna/[key]/[...path]` | İzole oyun dosyası: ayrı origin, `sandbox allow-scripts`, `allow-same-origin` yok | oyun erişim kuralı | 200, 404 |
| `GET /sertifika/[kod]/pdf` | Sertifika PDF'i | numarayı bilen | 200, 404, 410 (iptal) |
| `GET /yonetim/etkinlikler/[id]/sertifika-onizleme?tur=` | Şablon ön izleme PDF'i (FR-16.3) | `event.manage` | 200, 401, 404 |

## Server action'lar

`src/app/actions/*.ts`. Her action şu sırayla çalışır:
1. `requireUser` ile oturum ister. Herkese açık başvuru ve kimlik action'ları bunun dışındadır.
2. Form verisini servise verir. Servis `can()` ve zod ile kontrol eder.
3. `FormState` döner: `{ok}` ya da `{error, fields, values}`.

Next.js server action'larını yalnızca aynı origin'den kabul eder (CSRF koruması). Gövde sınırı 52 MB'tır (oyun paketi ve video için).

| Dosya | Action'lar |
| --- | --- |
| `admission.ts` | `decideAction`, `applyShortlistAction`, `retryEmailAction`, `respondAction`, `verifyStudentAction` |
| `application.ts` | `submitApplicationAction`, `updateApplicationAction` |
| `attendance.ts` | `deleteSessionAction`, `issueQrAction`, `markAttendanceAction`, `checkInAction` |
| `auth.ts` | `loginAction`, `requestResetAction`, `resetPasswordAction`, `activateAction`, `changePasswordAction`, `logoutAction`, `switchRoleAction`, `updateProfileAction` |
| `budget.ts` | `addSponsorAction`, `updateSponsorAction`, `deleteSponsorAction`, `addEntryAction`, `deleteEntryAction`, `addInventoryAction`, `updateInventoryAction`, `deleteInventoryAction`, `addCateringAction`, `deleteCateringAction` |
| `certificates.ts` | `issueEligibleAction`, `issueCertificateAction`, `revokeCertificateAction` |
| `creative.ts` | `saveInputsAction`, `setInputsDeadlineAction`, `hideInputAction`, `drawInputsAction` |
| `events.ts` | `updateEventInfoAction`, `setEventStatusAction`, `replaceStagesAction`, `replaceFaqsAction`, `replaceFormFieldsAction`, `publishThemeAction`, `republishThemeAction`, `updateSettingsAction`, `copyEventAction` |
| `games.ts` | `saveGameInfoAction`, `addGameMediaAction`, `removeGameMediaAction`, `saveVersionAction`, `finalizeGameAction`, `unfinalizeGameAction`, `setPublishedAction` |
| `jam.ts` | `setJamThemeAction`, `extendJamAction`, `createTaskAction`, `setTaskStatusAction`, `deleteTaskAction`, `addDevlogAction`, `openTicketAction`, `answerTicketAction`, `closeTicketAction` |
| `jury.ts` | `saveJuryScoreAction`, `setResultsScheduleAction`, `addAwardAction`, `deleteAwardAction`, `castVoteAction` |
| `media.ts` | `uploadMediaAction`, `toggleLikeAction`, `commentAction`, `hideCommentAction`, `reportAction`, `moderateAction`, `deleteMediaAction`, `setVisibilityAction`, `untagMeAction` |
| `notifications.ts` | `saveAnnouncementAction`, `deleteAnnouncementAction`, `markReadAction`, `markAllReadAction`, `saveTemplateAction`, `resetTemplateAction` |
| `operations.ts` | `addWorkspaceAction`, `deleteWorkspaceAction`, `assignWorkspaceAction`, `autoAssignAction`, `createStaffTaskAction`, `setStaffTaskStatusAction`, `deleteStaffTaskAction` |
| `payouts.ts` | `setRateAction`, `removeRateAction`, `recordWorkAction`, `correctMinutesAction`, `approveWorkAction`, `markPaidAction` |
| `review.ts` | `saveReviewAction`, `refreshGithubAction` |
| `teams.ts` | `commitTeamsAction`, `resetTeamsAction`, `moveMemberAction`, `setSkillAction` |
| `training.ts` | `planSessionAction`, `updateSessionAction`, `cancelSessionAction`, `addMaterialAction`, `deleteMaterialAction`, `askQuestionAction`, `answerQuestionAction`, `rateSessionAction` |
| `users.ts` | `setUserActiveAction`, `assignRoleAction` |

Action başına yetki kuralları için bkz. `docs/auth-matrix.md`. Servis sözleşmelerinin ayrıntısı her özelliğin `docs/features/FEAT-xx/technical-design.md` dosyasında.
