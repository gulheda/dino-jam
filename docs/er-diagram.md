# DINO JAM: ER diyagramı

`src/server/db/schema.ts` dosyasından üretildi (2026-12-15): 64 tablo, 136 yabancı anahtar. Migrasyonlar `drizzle/` altında (0000–0022).

`||--o{` zorunlu ilişki, `|o--o{` boş bırakılabilir ilişki demektir. Okunurluk için `users` tablosuna giden yabancı anahtarlar (aktör, sahip, atanan kişi) diyagramda değil, alttaki tabloda.

```mermaid
erDiagram
    announcements ||--o{ announcement_reads : "announcement_id"
    applications ||--o{ application_reviews : "application_id"
    applications |o--o{ email_outbox : "application_id"
    applications |o--o{ github_snapshots : "application_id"
    attendance ||--o{ attendance_changes : "attendance_id"
    awards |o--o{ certificates : "award_id"
    creative_inputs ||--o{ creative_draws : "input_id"
    events ||--o{ announcements : "event_id"
    events ||--o{ applications : "event_id"
    events ||--o{ awards : "event_id"
    events ||--o{ budget_entries : "event_id"
    events ||--o{ catering_plans : "event_id"
    events ||--o{ certificates : "event_id"
    events ||--o{ creative_draws : "event_id"
    events ||--o{ creative_inputs : "event_id"
    events ||--o{ devlogs : "event_id"
    events |o--o{ email_outbox : "event_id"
    events ||--o{ email_templates : "event_id"
    events ||--o{ event_faqs : "event_id"
    events ||--o{ event_form_fields : "event_id"
    events |o--o{ event_role_assignments : "event_id"
    events |o--o{ event_settings : "event_id"
    events ||--o{ event_stages : "event_id"
    events ||--o{ event_themes : "event_id"
    events ||--o{ files : "event_id"
    events ||--o{ games : "event_id"
    events ||--o{ inventory_items : "event_id"
    events ||--o{ jam_extensions : "event_id"
    events ||--o{ jury_scores : "event_id"
    events ||--o{ media_items : "event_id"
    events ||--o{ participant_skills : "event_id"
    events ||--o{ pay_rates : "event_id"
    events ||--o{ payouts : "event_id"
    events ||--o{ public_votes : "event_id"
    events ||--o{ reminder_sends : "event_id"
    events ||--o{ sponsors : "event_id"
    events ||--o{ staff_tasks : "event_id"
    events ||--o{ support_tickets : "event_id"
    events ||--o{ team_changes : "event_id"
    events ||--o{ team_members : "event_id"
    events ||--o{ team_tasks : "event_id"
    events ||--o{ teams : "event_id"
    events ||--o{ training_sessions : "event_id"
    events ||--o{ workspaces : "event_id"
    files |o--o{ applications : "transcript_file_id"
    game_versions ||--o{ game_assets : "version_id"
    games |o--o{ awards : "game_id"
    games ||--o{ game_media : "game_id"
    games ||--o{ game_versions : "game_id"
    games ||--o{ jury_scores : "game_id"
    games ||--o{ public_votes : "game_id"
    media_items ||--o{ media_comments : "media_id"
    media_items ||--o{ media_likes : "media_id"
    media_items ||--o{ media_people : "media_id"
    media_items ||--o{ media_reports : "media_id"
    media_items ||--o{ media_tags : "media_id"
    media_items ||--o{ media_teams : "media_id"
    sponsors |o--o{ budget_entries : "sponsor_id"
    sponsors |o--o{ catering_plans : "sponsor_id"
    sponsors |o--o{ inventory_items : "sponsor_id"
    teams ||--o{ creative_draws : "team_id"
    teams ||--o{ devlogs : "team_id"
    teams ||--o{ games : "team_id"
    teams ||--o{ media_teams : "team_id"
    teams |o--o{ support_tickets : "team_id"
    teams ||--o{ team_members : "team_id"
    teams ||--o{ team_tasks : "team_id"
    training_sessions ||--o{ attendance : "session_id"
    training_sessions ||--o{ attendance_codes : "session_id"
    training_sessions |o--o{ pay_rates : "session_id"
    training_sessions ||--o{ session_feedback : "session_id"
    training_sessions ||--o{ session_instructors : "session_id"
    training_sessions ||--o{ session_materials : "session_id"
    training_sessions ||--o{ session_questions : "session_id"
    training_sessions ||--o{ work_logs : "session_id"
    work_logs ||--o{ payouts : "work_log_id"
```

## `users` tablosuna bağlanan sütunlar

| Tablo | Sütunlar |
| --- | --- |
| announcement_reads | user_id |
| announcements | created_by |
| application_reviews | reviewer_id |
| applications | student_verified_by, user_id |
| attendance | recorded_by, user_id |
| attendance_changes | changed_by |
| attendance_codes | created_by |
| audit_logs | actor_id |
| budget_entries | created_by |
| certificates | issued_by, revoked_by, user_id |
| creative_inputs | hidden_by, user_id |
| devlogs | author_id |
| email_templates | updated_by |
| event_role_assignments | user_id |
| event_settings | updated_by |
| game_media | created_by |
| game_versions | created_by |
| games | published_by |
| inventory_items | responsible_id |
| jam_extensions | created_by |
| jury_scores | jury_id |
| media_comments | user_id |
| media_items | moderated_by, user_id |
| media_likes | user_id |
| media_people | tagged_by, user_id |
| media_reports | user_id |
| one_time_tokens | user_id |
| participant_skills | user_id |
| pay_rates | created_by, user_id |
| payouts | created_by, user_id |
| public_votes | user_id |
| reminder_sends | user_id |
| session_feedback | user_id |
| session_instructors | user_id |
| session_materials | uploaded_by |
| session_questions | answered_by, user_id |
| sessions | user_id |
| staff_tasks | assignee_id, created_by |
| support_tickets | created_by, replied_by |
| team_changes | changed_by, user_id |
| team_members | user_id |
| team_tasks | assignee_id, created_by |
| teams | created_by |
| training_sessions | instructor_id |
| work_logs | approved_by, user_id |

## Önemli kısıtlar

- `applications`: `UNIQUE(event_id, student_no)`; takip bağlantısı yalnızca SHA-256 özetiyle (`tracking_token_hash`) saklanır.
- `event_role_assignments`: `UNIQUE(user_id, event_id, role)`; rol yalnızca atandığı etkinlikte geçerlidir.
- `event_themes`: `UNIQUE(event_id, version)`; tema satırları güncellenmez (ADR-0004).
- `certificates`: türe ve kapsama göre kısmi benzersiz indeks; başlık, gövde ve imza tanımlama anında dondurulur.
- `workspaces`: `UNIQUE(event_id, name)`, `capacity > 0`; `teams.workspace_id` alan silinince boşa düşer.
- `media_people` ve `media_teams`: birincil anahtar (media_id, user_id/team_id).
- Ücret ve hakediş satırları onayda dondurulur; süre düzeltmesi denetim kaydına yazılır (AT-17).
