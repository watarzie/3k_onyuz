import { DestroyRef, Injectable, InjectionToken, NgZone, inject, signal } from '@angular/core';

/** Web Audio bağlamının bu servisin kullandığı dar yüzü (testte sahtesi verilir). */
export type SesBaglami = Pick<
  AudioContext,
  'state' | 'currentTime' | 'destination' | 'createOscillator' | 'createGain' | 'resume' | 'close'
>;

/** Sekmeler arası kanalın kullanılan yüzü (`BroadcastChannel`). */
export interface SesKanali {
  onmessage: ((olay: MessageEvent) => void) | null;
  postMessage(mesaj: unknown): void;
  close(): void;
}

/** Tarayıcı nesnelerinin üretimi; testte `BILDIRIM_SESI_ORTAMI` ile değiştirilir. */
export interface BildirimSesiOrtami {
  sesBaglamiOlustur(): SesBaglami | null;
  kanalOlustur(ad: string): SesKanali | null;
}

export const BILDIRIM_SESI_ORTAMI = new InjectionToken<BildirimSesiOrtami>(
  'BILDIRIM_SESI_ORTAMI',
  {
    providedIn: 'root',
    factory: () => ({
      sesBaglamiOlustur: () =>
        typeof window !== 'undefined' && typeof window.AudioContext === 'function'
          ? new window.AudioContext()
          : null,
      kanalOlustur: ad =>
        typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(ad) : null,
    }),
  }
);

/** İki çalma arasındaki en kısa süre; diğer sekmelerin çalması da sayılır. */
export const BILDIRIM_SESI_ARALIGI_MS = 3000;
/** Aynı anda çalmak isteyen sekmelerin birbirini duyması için beklenen süre. */
export const BILDIRIM_SESI_TALEP_BEKLEMESI_MS = 150;

const TERCIH_ANAHTARI = '3k_bildirim_sesi';
const KANAL_ADI = '3k-bildirim-sesi';
/** Askıdaki bağlam bu süreden geç açılırsa çan bayatlamıştır; çalınmaz. */
const GEC_ACILMA_SINIRI_MS = 1000;
const ANA_SES_DUZEYI = 0.15;

/** Çan: iki nota (A5 → E6); her notada temel ton ve hafif üst harmonikler. */
const NOTALAR: readonly { frekans: number; gecikme: number; sure: number }[] = [
  { frekans: 880, gecikme: 0, sure: 0.32 },
  { frekans: 1320, gecikme: 0.11, sure: 0.34 },
];
const HARMONIKLER: readonly { carpan: number; duzey: number }[] = [
  { carpan: 1, duzey: 1 },
  { carpan: 2, duzey: 0.16 },
  { carpan: 3, duzey: 0.04 },
];

interface SesTalebi {
  tur: 'talep';
  sekme: string;
}

function sesTalebiMi(veri: unknown): veri is SesTalebi {
  if (typeof veri !== 'object' || veri === null) return false;
  const aday = veri as Partial<SesTalebi>;
  return aday.tur === 'talep' && typeof aday.sekme === 'string';
}

/**
 * Yeni bildirim ve onay talebi için kısa, dosyasız bir çan çalar (Web Audio).
 *
 * - Ses bağlamı ilk kullanıcı etkileşiminde açılır; tarayıcının otomatik ses kısıtına uyulur.
 *   Bağlam yoksa veya açılamazsa çalma sessizce atlanır.
 * - Tercih tarayıcıda saklanır (`3k_bildirim_sesi`, varsayılan açık); oturum kapanınca silinmez.
 * - Açık sekmelerden yalnız biri çalar ve iki çan arasında en az 3 sn bırakılır.
 */
@Injectable({ providedIn: 'root' })
export class BildirimSesiService {
  private readonly ortam = inject(BILDIRIM_SESI_ORTAMI);
  private readonly sekmeKimligi =
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  private readonly kanal: SesKanali | null;
  private baglam: SesBaglami | null = null;
  private sonCalmaZamani = Number.NEGATIVE_INFINITY;
  private bekleyenTalep: ReturnType<typeof setTimeout> | null = null;

  readonly etkin = signal(this.tercihiOku());

  constructor() {
    this.kanal = this.ortam.kanalOlustur(KANAL_ADI);
    if (this.kanal) this.kanal.onmessage = olay => this.kanalMesajiAlindi(olay.data);

    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.talebiIptalEt();
      this.kanal?.close();
      this.baglamiKapat();
    });
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    // Her tıklamada değişiklik denetimi başlatmamak için zone dışında dinlenir.
    const etkilesim = () => {
      if (this.etkin()) this.baglamiHazirla();
    };
    inject(NgZone).runOutsideAngular(() => {
      document.addEventListener('pointerdown', etkilesim, true);
      document.addEventListener('keydown', etkilesim, true);
    });
    const tercihDegisti = (olay: StorageEvent) => {
      if (olay.key !== TERCIH_ANAHTARI) return;
      const acik = olay.newValue !== 'kapali';
      this.etkin.set(acik);
      // Başka sekmede kapatıldıysa bu sekmenin bekleyen çanı da çalmaz.
      if (!acik) this.talebiIptalEt();
    };
    window.addEventListener('storage', tercihDegisti);
    destroyRef.onDestroy(() => {
      document.removeEventListener('pointerdown', etkilesim, true);
      document.removeEventListener('keydown', etkilesim, true);
      window.removeEventListener('storage', tercihDegisti);
    });
  }

  /** Yeni olay çanı: kapalıysa, bu sekme çalamıyorsa ya da son 3 sn içinde çalındıysa sessizdir. */
  cal(): void {
    if (!this.etkin() || !this.baglam || this.bekleyenTalep) return;
    if (Date.now() - this.sonCalmaZamani < BILDIRIM_SESI_ARALIGI_MS) return;

    if (!this.kanal) {
      this.sonCalmaZamani = Date.now();
      this.calmayiDene();
      return;
    }

    // Diğer sekmeler talebi duyar; aynı anda isteyen olursa küçük kimlikli sekme çalar.
    const talep: SesTalebi = { tur: 'talep', sekme: this.sekmeKimligi };
    this.kanal.postMessage(talep);
    this.bekleyenTalep = setTimeout(() => {
      this.bekleyenTalep = null;
      this.sonCalmaZamani = Date.now();
      this.calmayiDene();
    }, BILDIRIM_SESI_TALEP_BEKLEMESI_MS);
  }

  /** Ayardaki "Dinle": kullanıcı tıklamasıyla çağrılır; tercih ve aralıktan bağımsız çalar. */
  onizle(): void {
    this.baglamiHazirla();
    this.calmayiDene(true);
  }

  degistir(): void {
    const yeni = !this.etkin();
    this.etkin.set(yeni);
    this.tercihiYaz(yeni);
    // Anahtar bir tıklamayla değişir: ses açıldıysa bağlam bu etkileşimde hazırlanır.
    if (yeni) this.baglamiHazirla();
    else this.talebiIptalEt();
  }

  private baglamiHazirla(): void {
    try {
      this.baglam ??= this.ortam.sesBaglamiOlustur();
      if (this.baglam && this.baglam.state !== 'running') {
        this.baglam.resume().catch(() => undefined);
      }
    } catch {
      this.baglam = null;
    }
  }

  /** `onizlemeMi` yalnız "Dinle" içindir; olay çanı tercih kapanmışsa son anda da durur. */
  private calmayiDene(onizlemeMi = false): void {
    const baglam = this.baglam;
    const izinli = () => onizlemeMi || this.etkin();
    if (!baglam || !izinli()) return;
    if (baglam.state === 'running') {
      this.notalariCal(baglam);
      return;
    }

    const istendi = Date.now();
    let acilis: Promise<void>;
    try {
      acilis = baglam.resume();
    } catch {
      return;
    }
    acilis
      .then(() => {
        const zamaninda = Date.now() - istendi <= GEC_ACILMA_SINIRI_MS;
        if (baglam.state === 'running' && zamaninda && izinli()) {
          this.notalariCal(baglam);
        }
      })
      .catch(() => undefined);
  }

  private notalariCal(baglam: SesBaglami): void {
    try {
      const baslangic = baglam.currentTime + 0.01;
      const ana = baglam.createGain();
      ana.gain.value = ANA_SES_DUZEYI;
      ana.connect(baglam.destination);

      let sonBitis = 0;
      let sonOsilator: OscillatorNode | null = null;
      for (const nota of NOTALAR) {
        const t = baslangic + nota.gecikme;
        const zarf = baglam.createGain();
        zarf.gain.setValueAtTime(0.0001, t);
        zarf.gain.exponentialRampToValueAtTime(1, t + 0.012);
        zarf.gain.exponentialRampToValueAtTime(0.0001, t + nota.sure);
        zarf.connect(ana);

        for (const harmonik of HARMONIKLER) {
          const osilator = baglam.createOscillator();
          const duzey = baglam.createGain();
          osilator.type = 'sine';
          osilator.frequency.value = nota.frekans * harmonik.carpan;
          duzey.gain.value = harmonik.duzey;
          osilator.connect(duzey);
          duzey.connect(zarf);
          osilator.start(t);
          osilator.stop(t + nota.sure + 0.02);
          if (t + nota.sure >= sonBitis) {
            sonBitis = t + nota.sure;
            sonOsilator = osilator;
          }
        }
      }
      // Son ton bitince bütün çan çizgesi hedeften ayrılır ve toplanır.
      if (sonOsilator) sonOsilator.onended = () => ana.disconnect();
    } catch {
      // Ses çalınamaması iş akışını etkilemez.
    }
  }

  private kanalMesajiAlindi(veri: unknown): void {
    if (!sesTalebiMi(veri) || veri.sekme === this.sekmeKimligi) return;

    // Başka sekme çalıyor: aralık onun talebinden sayılır.
    this.sonCalmaZamani = Math.max(this.sonCalmaZamani, Date.now());
    if (this.bekleyenTalep && veri.sekme < this.sekmeKimligi) this.talebiIptalEt();
  }

  private baglamiKapat(): void {
    const baglam = this.baglam;
    this.baglam = null;
    if (!baglam || baglam.state === 'closed') return;
    try {
      void baglam.close().catch(() => undefined);
    } catch {
      // Kapatılamayan bağlam sayfa kapanınca tarayıcıca serbest bırakılır.
    }
  }

  private talebiIptalEt(): void {
    if (this.bekleyenTalep) clearTimeout(this.bekleyenTalep);
    this.bekleyenTalep = null;
  }

  private tercihiOku(): boolean {
    try {
      return localStorage.getItem(TERCIH_ANAHTARI) !== 'kapali';
    } catch {
      return true;
    }
  }

  private tercihiYaz(acik: boolean): void {
    try {
      localStorage.setItem(TERCIH_ANAHTARI, acik ? 'acik' : 'kapali');
    } catch {
      // Depolama kapalıysa tercih yalnız bu sekmede geçerli kalır.
    }
  }
}
