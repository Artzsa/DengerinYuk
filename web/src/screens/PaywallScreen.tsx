import { useState } from 'react';
import { api } from '../api';
import { CheckIcon } from '../components/Illustrations';
import { fill, uiStrings, type UiLanguage } from '../i18n';

interface PaywallScreenProps {
  totalCards: number;
  unlocked: boolean;
  language: UiLanguage;
  onBack: () => void;
  onUnlocked: () => void;
}

export function PaywallScreen({ totalCards, unlocked, language, onBack, onUnlocked }: PaywallScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const t = uiStrings(language);

  const heading = totalCards > 0 ? fill(t.paywallHeading, { total: totalCards }) : t.paywallHeadingNoTotal;
  const benefit = totalCards > 0 ? fill(t.benefitCards, { total: totalCards }) : t.benefitAllCards;

  const checkout = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api.checkout();
      if (result.unlocked) {
        onUnlocked();
        return;
      }
      if (result.redirectUrl) {
        window.location.href = result.redirectUrl;
        return;
      }
      throw new Error('Gateway pembayaran tidak mengembalikan halaman pembayaran.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Pembayaran gagal dimulai. Coba lagi.');
      setBusy(false);
    }
  };

  return (
    <main className="screen paywall-screen">
      <h1>{heading}</h1>
      <p className="paywall-subtitle">{t.paywallSubtitle}</p>

      <ul className="benefit-list">
        <li><CheckIcon size={26} /> {benefit}</li>
        <li><CheckIcon size={26} /> {t.benefitNoAds}</li>
        <li><CheckIcon size={26} /> {t.benefitReport}</li>
        <li><CheckIcon size={26} /> {t.benefitUpdate}</li>
      </ul>

      <div className="price-box">
        <span className="price-old">Rp99.000</span>
        <strong>Rp29.000</strong>
        <span>{t.oncePay}</span>
      </div>

      {unlocked ? (
        <p className="prototype-note" role="status">
          {t.unlockedNote}
        </p>
      ) : (
        <>
          <p className="payment-methods">QRIS · VA · E-Wallet · Kartu melalui Midtrans</p>
          <button type="button" className="button button-primary paywall-checkout" onClick={() => void checkout()} disabled={busy}>
            {busy ? t.creatingOrder : t.payButton}
          </button>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <p className="prototype-note" role="note">
            {t.secureNote}
          </p>
        </>
      )}

      <button type="button" className="button button-secondary" onClick={onBack}>
        {t.backToHome}
      </button>
    </main>
  );
}
