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
/** Askıdaki bağlam bu süreden geç açılırsa olay çanı bayatlamıştır; çalınmaz ("Dinle"ye uygulanmaz). */
const GEC_ACILMA_SINIRI_MS = 1000;
/**
 * "Dinle"de askıdaki bağlamın açılması için beklenen en uzun süre. Ses aygıtı (ör. Windows'ta kulaklık) ilk açılışta
 * yavaş uyanabilir; tarayıcı sesi engellediyse açılma sözü hiç yerine gelmez, bu süre sonunda "çalınamadı" denir.
 */
export const BILDIRIM_SESI_ONIZLEME_BEKLEMESI_MS = 3000;
/** Notalar üst üste çınladığı için ana düzey, notaların toplamı kırpılmayacak kadar tutulur. */
const ANA_SES_DUZEYI = 0.24;

/**
 * Melodi (~2,5 sn): La majör arpej (A5 → C#6 → E6 → A6) ve yankı gibi dönen E6 → A6. Her nota çan gibi uzun söner;
 * kısa tek çan kalabalık ortamda kaçabildiği için kullanıcı isteğiyle uzatıldı. Her notada temel ton ve hafif üst
 * harmonikler vardır.
 */
export const BILDIRIM_SESI_NOTALARI: readonly { frekans: number; gecikme: number; sure: number; duzey: number }[] = [
  { frekans: 880, gecikme: 0, sure: 0.7, duzey: 0.85 },
  { frekans: 1108.73, gecikme: 0.16, sure: 0.7, duzey: 0.8 },
  { frekans: 1318.51, gecikme: 0.32, sure: 0.8, duzey: 0.8 },
  { frekans: 1760, gecikme: 0.5, sure: 1.3, duzey: 0.75 },
  { frekans: 1318.51, gecikme: 1.1, sure: 1.0, duzey: 0.55 },
  { frekans: 1760, gecikme: 1.32, sure: 1.2, duzey: 0.6 },
];
const NOTALAR = BILDIRIM_SESI_NOTALARI;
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
      void this.calmayiDene();
      return;
    }

    // Diğer sekmeler talebi duyar; aynı anda isteyen olursa küçük kimlikli sekme çalar.
    const talep: SesTalebi = { tur: 'talep', sekme: this.sekmeKimligi };
    this.kanal.postMessage(talep);
    this.bekleyenTalep = setTimeout(() => {
      this.bekleyenTalep = null;
      this.sonCalmaZamani = Date.now();
      void this.calmayiDene();
    }, BILDIRIM_SESI_TALEP_BEKLEMESI_MS);
  }

  /**
   * Ayardaki "Dinle": kullanıcı tıklamasıyla çağrılır; tercih ve aralıktan bağımsız çalar. Sonuç çanın çalınıp
   * çalınamadığıdır (tarayıcı sesi engellediyse ya da ses bağlamı yoksa `false`); ekran kullanıcıya bunu söyler.
   */
  onizle(): Promise<boolean> {
    this.baglamiHazirla();
    return this.calmayiDene(true);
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

  /**
   * `onizlemeMi` yalnız "Dinle" içindir: geç açılan bağlamda da çalar (en çok `BILDIRIM_SESI_ONIZLEME_BEKLEMESI_MS`
   * beklenir). Olay çanı tercih kapanmışsa son anda da durur. Sonuç çanın çalınıp çalınmadığıdır.
   */
  private calmayiDene(onizlemeMi = false): Promise<boolean> {
    const baglam = this.baglam;
    const izinli = () => onizlemeMi || this.etkin();
    if (!baglam || !izinli()) return Promise.resolve(false);
    if (baglam.state === 'running') return Promise.resolve(this.notalariCal(baglam));

    const istendi = Date.now();
    let acilis: Promise<void>;
    try {
      acilis = baglam.resume();
    } catch {
      return Promise.resolve(false);
    }
    // Olay çanı geç açılırsa bayattır; "Dinle" en çok önizleme beklemesi kadar bekler. Engellenen bağlamın açılma sözü
    // hiç yerine gelmeyebilir: süre dolunca "çalınamadı" denir ve sonradan açılan bağlam çalmaz (uyarıyla çelişmesin).
    const sinirMs = onizlemeMi ? BILDIRIM_SESI_ONIZLEME_BEKLEMESI_MS : GEC_ACILMA_SINIRI_MS;
    let sureDoldu = false;
    const cal = acilis
      .then(() => {
        const zamaninda = !sureDoldu && Date.now() - istendi <= sinirMs;
        return baglam.state === 'running' && zamaninda && izinli() && this.notalariCal(baglam);
      })
      .catch(() => false);
    if (!onizlemeMi) return cal;

    let zamanlayici: ReturnType<typeof setTimeout> | null = null;
    const zamanAsimi = new Promise<boolean>(coz => {
      zamanlayici = setTimeout(() => {
        sureDoldu = true;
        coz(false);
      }, sinirMs);
    });
    return Promise.race([cal, zamanAsimi]).finally(() => {
      if (zamanlayici) clearTimeout(zamanlayici);
    });
  }

  /** Çanı çalar; çizge kurulamazsa `false`. */
  private notalariCal(baglam: SesBaglami): boolean {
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
        zarf.gain.exponentialRampToValueAtTime(nota.duzey, t + 0.012);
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
      return true;
    } catch {
      // Ses çalınamaması iş akışını etkilemez.
      return false;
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
