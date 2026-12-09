/** Görev ve destek durum etiketleri (istemci de kullanır). */
export const TASK_COLUMNS = [["todo", "Yapılacak"], ["doing", "Yapılıyor"], ["done", "Bitti"]] as const;
export const TICKET_STATUS = { open: ["badge--brick", "AÇIK"], answered: ["badge--cyan", "YANITLANDI"], closed: ["badge--muted", "KAPALI"] } as const;
