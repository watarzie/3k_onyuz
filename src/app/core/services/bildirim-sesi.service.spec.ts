import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import {
  BILDIRIM_SESI_ARALIGI_MS,
  BILDIRIM_SESI_NOTALARI,
  BILDIRIM_SESI_ONIZLEME_BEKLEMESI_MS,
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

/** Bir melodi = her nota × üç harmonik. */
const CAN_OSILATORU = BILDIRIM_SESI_NOTALARI.length * 3;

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

  it('dinle tercih kapalıyken de çalar ve çaldığını bildirir', fakeAsync(() => {
    localStorage.setItem(TERCIH_ANAHTARI, 'kapali');
    const servis = olustur();
    let sonuc: boolean | undefined;
    servis.onizle().then(caldi => (sonuc = caldi));
    flushMicrotasks();
    expect(baglam.osilatorSayisi).toBe(CAN_OSILATORU);
    expect(sonuc).toBeTrue();
  }));

  /** Askıdaki bağlam `ms` sonra açılır (ör. Windows'ta yavaş uyanan ses aygıtı). */
  function gecAcilsin(ms: number): void {
    baglam.state = 'suspended';
    baglam.resumeSonucu = () =>
      new Promise<void>(coz =>
        setTimeout(() => {
          baglam.state = 'running';
          coz();
        }, ms)
      );
  }

  it('dinle, ses aygıtı geç uyansa da (2 sn sonra) çalar', fakeAsync(() => {
    gecAcilsin(2000);
    const servis = olustur();
    let sonuc: boolean | undefined;
    servis.onizle().then(caldi => (sonuc = caldi));
    tick(2000);
    flushMicrotasks();
    expect(baglam.osilatorSayisi).toBe(CAN_OSILATORU);
    expect(sonuc).toBeTrue();
  }));

  it('olay çanı geç açılan bağlamda bayattır, çalmaz', fakeAsync(() => {
    gecAcilsin(2000);
    const servis = olustur();
    etkilesimYap();
    servis.cal();
    tick(2000);
    flushMicrotasks();
    expect(baglam.osilatorSayisi).toBe(0);
  }));

  it('tarayıcı sesi engellerse dinle süre sonunda çalınamadı der; sonradan açılan bağlam çalmaz', fakeAsync(() => {
    gecAcilsin(BILDIRIM_SESI_ONIZLEME_BEKLEMESI_MS + 5000);
    const servis = olustur();
    let sonuc: boolean | undefined;
    servis.onizle().then(caldi => (sonuc = caldi));
    tick(BILDIRIM_SESI_ONIZLEME_BEKLEMESI_MS);
    flushMicrotasks();
    expect(sonuc).toBeFalse();
    expect(baglam.osilatorSayisi).toBe(0);

    tick(5000);
    flushMicrotasks();
    expect(baglam.osilatorSayisi).toBe(0);
  }));

  it('ses bağlamı oluşturulamıyorsa dinle çalınamadı der', fakeAsync(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: BILDIRIM_SESI_ORTAMI, useValue: { sesBaglamiOlustur: () => null, kanalOlustur: () => null } },
      ],
    });
    const servis = TestBed.inject(BildirimSesiService);
    let sonuc: boolean | undefined;
    servis.onizle().then(caldi => (sonuc = caldi));
    flushMicrotasks();
    expect(sonuc).toBeFalse();
  }));

  it('melodi 2–3 sn sürer ve aralıktan kısadır', () => {
    const bitis = Math.max(...BILDIRIM_SESI_NOTALARI.map(n => n.gecikme + n.sure));
    expect(bitis).toBeGreaterThanOrEqual(2);
    expect(bitis).toBeLessThanOrEqual(3);
    expect(bitis * 1000).toBeLessThan(BILDIRIM_SESI_ARALIGI_MS);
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
