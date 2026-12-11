/** Numara ile sorgu: düz GET formu, JS gerekmez. */
export function VerifyForm({ initial = "" }: { initial?: string }) {
  return (
    <form action="/sertifika" method="get" className="form cert-verify" role="search" aria-label="Sertifika doğrula">
      <div className="field">
        <label htmlFor="kod" className="field__label">Belge numarası</label>
        <input id="kod" name="kod" className="field__input font-mono cert-verify__input" defaultValue={initial} placeholder="DJ27-XXXX-XXXX"
          autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} required aria-describedby="kod-help" />
        <p id="kod-help" className="field__help">Belgenin altındaki numarayı yaz ya da belgedeki QR kodu telefonunla okut.</p>
      </div>
      <button type="submit" className="pixel-btn pixel-btn--primary">Doğrula</button>
    </form>
  );
}
