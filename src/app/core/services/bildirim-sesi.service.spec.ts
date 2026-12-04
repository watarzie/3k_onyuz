import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import {
  BILDIRIM_SESI_ARALIGI_MS,
  BILDIRIM_SESI_ORTAMI,
  BILDIRIM_SESI_TALEP_BEKLEMESI_MS,
  BildirimSesiService,
  SesBaglami,
  SesKanali,
} from './bildirim-sesi.service';

const TERCIH_ANAHTARI = '3k_bildirim_sesi';

class SahteParametre {
  value = 0;
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
}

class SahteDugum {
  connect(): void {}
  disconnect(): void {}
}

class SahteSesBaglami {
  state: AudioContextState = 'running';
  currentTime = 0;
  destination = {} as AudioDestinationNode;
  osilatorSayisi = 0;
  resumeSonucu: () => Promise<void> = () => Promise.resolve();

  createGain(): GainNode {
    return Object.assign(new SahteDugum(), { gain: new SahteParametre() }) as unknown as GainNode;
  }

  createOscillator(): OscillatorNode {
    this.osilatorSayisi++;
    return Object.assign(new SahteDugum(), {
      type: 'sine',
      frequency: new SahteParametre(),
      onended: null,
      start: () => undefined,
      stop: () => undefined,
    }) as unknown as OscillatorNode;
  }

  resume(): Promise<void> {
    return this.resumeSonucu();
  }

  kapatildi = 0;
  close(): Promise<void> {
    this.kapatildi++;
    this.state = 'closed';
    return Promise.resolve();
  }
}

class SahteKanal implements SesKanali {
  onmessage: ((olay: MessageEvent) => void) | null = null;
  gonderilenler: unknown[] = [];
  postMessage(mesaj: unknown): void {
    this.gonderilenler.push(mesaj);
  }
  close(): void {}
  baskaSekmedenAl(veri: unknown): void {
    this.onmessage?.({ data: veri } as MessageEvent);
  }
}

/** Bir çan = iki nota × üç harmonik. */
const CAN_OSILATORU = 6;

describe('BildirimSesiService', () => {
  let baglam: SahteSesBaglami;
  let kanal: SahteKanal | null;

  function olustur(): BildirimSesiService {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: BILDIRIM_SESI_ORTAMI,
          useValue: {
            sesBaglamiOlustur: () => baglam as unknown as SesBaglami,
            kanalOlustur: () => kanal,
          },
        },
      ],
    });
    return TestBed.inject(BildirimSesiService);
  }

  function etkilesimYap(): void {
    document.dispatchEvent(new Event('pointerdown'));
  }

  beforeEach(() => {
    localStorage.removeItem(TERCIH_ANAHTARI);
    baglam = new SahteSesBaglami();
    kanal = null;
  });

  afterEach(() => localStorage.removeItem(TERCIH_ANAHTARI));

  it('kullanıcı etkileşimi olmadan bağlam açılmaz ve çalmaz', () => {
    const servis = olustur();
    servis.cal();
    expect(baglam.osilatorSayisi).toBe(0);
  });

  it('etkileşimden sonra tek çan çalar; kapalıyken çalmaz ve tercih saklanır', () => {
    const servis = olustur();
    etkilesimYap();

    servis.degistir();
    expect(servis.etkin()).toBeFalse();
    expect(localStorage.getItem(TERCIH_ANAHTARI)).toBe('kapali');
    servis.cal();
    expect(baglam.osilatorSayisi).toBe(0);

    servis.degistir();
    expect(localStorage.getItem(TERCIH_ANAHTARI)).toBe('acik');
    servis.cal();
    expect(baglam.osilatorSayisi).toBe(CAN_OSILATORU);
  });

  it('kayıtlı kapalı tercihiyle başlar', () => {
    localStorage.setItem(TERCIH_ANAHTARI, 'kapali');
    const servis = olustur();
    etkilesimYap();
    servis.cal();
    expect(servis.etkin()).toBeFalse();
    expect(baglam.osilatorSayisi).toBe(0);
  });

  it('3 sn içinde iki çağrıda tek çalar, aralık dolunca yeniden çalar', fakeAsync(() => {
    const servis = olustur();
    etkilesimYap();

    servis.cal();
    tick(1000);
    servis.cal();
    expect(baglam.osilatorSayisi).toBe(CAN_OSILATORU);

    tick(BILDIRIM_SESI_ARALIGI_MS);
    servis.cal();
    expect(baglam.osilatorSayisi).toBe(2 * CAN_OSILATORU);
  }));

  it('askıdaki bağlam açılamazsa hata fırlatmadan sessiz kalır', fakeAsync(() => {
    baglam.state = 'suspended';
    baglam.resumeSonucu = () => Promise.reject(new Error('izin yok'));
    const servis = olustur();
    etkilesimYap();

    expect(() => servis.cal()).not.toThrow();
    flushMicrotasks();
    expect(baglam.osilatorSayisi).toBe(0);
  }));

  it('askıdaki bağlam açılırsa çalar', fakeAsync(() => {
    baglam.state = 'suspended';
    baglam.resumeSonucu = () =>
      Promise.resolve().then(() => {
        baglam.state = 'running';
      });
    const servis = olustur();
    servis.onizle();
    expect(baglam.osilatorSayisi).toBe(0);
    flushMicrotasks();
    expect(baglam.osilatorSayisi).toBe(CAN_OSILATORU);
  }));

  it('dinle tercih kapalıyken de çalar', () => {
    localStorage.setItem(TERCIH_ANAHTARI, 'kapali');
    const servis = olustur();
    servis.onizle();
    expect(baglam.osilatorSayisi).toBe(CAN_OSILATORU);
  });

  it('servis yok edilince ses bağlamını kapatır', () => {
    olustur();
    etkilesimYap();
    TestBed.resetTestingModule();
    expect(baglam.kapatildi).toBe(1);
  });

  describe('sekmeler arası', () => {
    beforeEach(() => (kanal = new SahteKanal()));

    it('talebini yayınlar ve bekleme sonunda çalar', fakeAsync(() => {
      const servis = olustur();
      etkilesimYap();

      servis.cal();
      expect(kanal!.gonderilenler.length).toBe(1);
      expect(baglam.osilatorSayisi).toBe(0);
      tick(BILDIRIM_SESI_TALEP_BEKLEMESI_MS);
      expect(baglam.osilatorSayisi).toBe(CAN_OSILATORU);
    }));

    it('başka sekme son 3 sn içinde çaldıysa çalmaz', fakeAsync(() => {
      const servis = olustur();
      etkilesimYap();

      kanal!.baskaSekmedenAl({ tur: 'talep', sekme: 'zzz' });
      tick(1000);
      servis.cal();
      tick(BILDIRIM_SESI_TALEP_BEKLEMESI_MS);
      expect(baglam.osilatorSayisi).toBe(0);
      expect(kanal!.gonderilenler.length).toBe(0);
    }));

    it('başka sekmede ses kapatılınca bekleyen çan çalmaz', fakeAsync(() => {
      const servis = olustur();
      etkilesimYap();

      servis.cal();
      window.dispatchEvent(
        new StorageEvent('storage', { key: TERCIH_ANAHTARI, newValue: 'kapali' })
      );
      tick(BILDIRIM_SESI_TALEP_BEKLEMESI_MS);
      expect(servis.etkin()).toBeFalse();
      expect(baglam.osilatorSayisi).toBe(0);
    }));

    it('aynı anda isteyen sekmelerden küçük kimlikli olan çalar', fakeAsync(() => {
      const servis = olustur();
      etkilesimYap();

      servis.cal();
      // '0' her zaman üretilen kimlikten küçüktür: öteki sekme kazanır, bu sekme vazgeçer.
      kanal!.baskaSekmedenAl({ tur: 'talep', sekme: '0' });
      tick(BILDIRIM_SESI_TALEP_BEKLEMESI_MS);
      expect(baglam.osilatorSayisi).toBe(0);
    }));
  });
});
