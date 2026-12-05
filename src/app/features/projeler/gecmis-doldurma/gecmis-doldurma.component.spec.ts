import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ProjeMuduruService } from '../../../core/services/proje-muduru.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  ApiResult,
  ProjeMuduruDoldurmaDurumu,
  ProjeMuduruDoldurmaKaynagi,
  ProjeMuduruDoldurmaOnizlemesi,
  ProjeMuduruDoldurmaSatiri,
  ProjeMuduruDoldurmaSonucu,
  ProjeMuduruEslesmeTuru,
} from '../../../shared/models';
import { GecmisDoldurmaComponent } from './gecmis-doldurma.component';

describe('GecmisDoldurmaComponent', () => {
  let api: jasmine.SpyObj<ProjeMuduruService>;
  let toast: jasmine.SpyObj<ToastService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  const PLAN = 'b'.repeat(64);

  // Sentetik proje numaraları ve adlar.
  const satir = (projeId: number, ek: Partial<ProjeMuduruDoldurmaSatiri> = {}): ProjeMuduruDoldurmaSatiri => ({
    projeId, projeNo: `PRJ-${projeId}`, projeTipiId: 1, durum: ProjeMuduruDoldurmaDurumu.Atanacak,
    kaynak: ProjeMuduruDoldurmaKaynagi.AnaCeki, okunanAd: 'Deniz Örnek', kullaniciId: 4,
    kullaniciAdSoyad: 'Deniz Örnek', eslesme: ProjeMuduruEslesmeTuru.AdSoyad, ...ek,
  });
  const onizleme = (
    items: ProjeMuduruDoldurmaSatiri[] = [
      satir(1),
      satir(2, { projeTipiId: 2, kaynak: ProjeMuduruDoldurmaKaynagi.KaynakProje, okunanAd: '<b>Kaan</b> Sentetik',
        kullaniciId: 9, kullaniciAdSoyad: '<i>Kaan</i> Sentetik', eslesme: ProjeMuduruEslesmeTuru.KaynakProje }),
      satir(3, { durum: ProjeMuduruDoldurmaDurumu.DosyaYok, kaynak: null, okunanAd: null, kullaniciId: null,
        kullaniciAdSoyad: null, eslesme: null }),
      satir(4, { durum: ProjeMuduruDoldurmaDurumu.BirdenCokKullanici, okunanAd: 'Ece Deneme', kullaniciId: null,
        kullaniciAdSoyad: null, eslesme: null }),
    ],
    atanacak = 2,
    plan = PLAN,
  ): ProjeMuduruDoldurmaOnizlemesi => ({
    ozet: { toplamProje: 40, atanacak, zatenAtanmis: 27, dosyaYok: 5, satirYok: 1, okunamadi: 1, sahaKaynagiYok: 1,
      kullaniciBulunamadi: 2, birdenCokKullanici: 1 },
    planOzeti: plan,
    satirlar: { items, pageNumber: 1, pageSize: 25, totalCount: items.length, totalPages: 1, hasPreviousPage: false,
      hasNextPage: false },
  });
  const basarili = <T>(value: T): ApiResult<T> => ({ isSuccess: true, value });

  function kur() {
    api = jasmine.createSpyObj<ProjeMuduruService>('ProjeMuduruService', ['gecmisDoldurmaOnizle', 'gecmisDoldur']);
    api.gecmisDoldurmaOnizle.and.returnValue(of(basarili(onizleme())));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [GecmisDoldurmaComponent],
      providers: [
        { provide: ProjeMuduruService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmService, useValue: confirm },
      ],
    });
    const fixture: ComponentFixture<GecmisDoldurmaComponent> = TestBed.createComponent(GecmisDoldurmaComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const uygulananlar: ProjeMuduruDoldurmaSonucu[] = [];
    let kapanma = 0;
    c.uygulandi.subscribe((s) => uygulananlar.push(s));
    c.kapandi.subscribe(() => kapanma++);
    const el = fixture.nativeElement as HTMLElement;
    const tikla = (secici: string) => {
      el.querySelector<HTMLButtonElement>(secici)!.click();
      fixture.detectChanges();
    };
    return { fixture, c, el, tikla, uygulananlar, kapanma: () => kapanma };
  }

  it('önce bilgi, eşleşmeyen notu ve uzun sürer notu gösterir; önizleme istenirken düğme kilitlenir', () => {
    const { fixture, el, tikla } = kur();
    expect(el.querySelector('[data-giris]')).not.toBeNull();
    expect(el.querySelector('[data-eslesmeyen]')?.textContent?.trim()).toBe(
      'Eşleşmeyen projeler atanmaz; onları listeden elle atayabilirsiniz.');
    expect(el.querySelector('[data-uzun-surer]')?.textContent).toContain('uzun sürebilir');
    expect(el.querySelector('[data-uzun-surer]')?.textContent).toContain('son taramadan');
    expect(api.gecmisDoldurmaOnizle).not.toHaveBeenCalled();

    const bekleyen = new Subject<ApiResult<ProjeMuduruDoldurmaOnizlemesi>>();
    api.gecmisDoldurmaOnizle.and.returnValue(bekleyen);
    tikla('[data-onizleme-al]');
    // İlk önizleme dosyaları taratır.
    expect(api.gecmisDoldurmaOnizle).toHaveBeenCalledOnceWith({ sayfa: 1, boyut: 25, durum: null, yenile: true });
    expect(el.querySelector<HTMLButtonElement>('[data-onizleme-al]')!.disabled).toBeTrue();
    expect(el.querySelector('[data-yukleniyor]')?.textContent).toContain('Dosyalar okunuyor');

    bekleyen.next(basarili(onizleme()));
    fixture.detectChanges();
    expect(el.querySelector('[data-yukleniyor]')).toBeNull();
    expect(el.querySelectorAll('[data-proje]').length).toBe(4);
  });

  it('özet hapları 1–8 durumunu gösterir; satırda atanacak kullanıcı ve eşleşme türü çevrilmiş metindir', () => {
    const { el, tikla } = kur();
    tikla('[data-onizleme-al]');
    const haplar = Array.from(el.querySelectorAll('.gd-hap')).map((h) => h.textContent?.replace(/\s+/g, ' ').trim());
    expect(haplar).toEqual([
      '40Toplam proje', '2Atanacak', '27Zaten atanmış', '2Kullanıcı bulunamadı', '1Birden çok kullanıcı',
      '5Dosya yok', '1Satır yok', '1Okunamadı', '1Saha kaynağı yok',
    ]);
    const birinci = el.querySelector('[data-proje="1"] [data-kullanici]')!;
    expect(birinci.textContent).toContain('Deniz Örnek');
    expect(birinci.querySelector('[data-eslesme]')?.textContent?.trim()).toBe('Ad Soyad');
    const ikinci = el.querySelector('[data-proje="2"]')!;
    expect(ikinci.textContent).toContain('Saha');
    expect(ikinci.querySelector('[data-eslesme]')?.textContent?.trim()).toBe('Kaynak proje');
    // Okunan ad ve kullanıcı adı düz metindir: etiket olarak işlenmez.
    expect(ikinci.querySelector('b')).toBeNull();
    expect(ikinci.querySelector('i:not([class])')).toBeNull();
    expect(ikinci.textContent).toContain('<b>Kaan</b> Sentetik');
    expect(ikinci.textContent).toContain('<i>Kaan</i> Sentetik');
    const ucuncu = el.querySelector('[data-proje="3"]')!;
    expect(ucuncu.querySelector('.gd-rozet')?.textContent?.trim()).toBe('Dosya yok');
    expect(ucuncu.querySelectorAll('.gd-yok').length).toBe(3);
    const dorduncu = el.querySelector('[data-proje="4"]')!;
    expect(dorduncu.querySelector('.gd-rozet')?.textContent?.trim()).toBe('Birden çok kullanıcı');
    expect(dorduncu.querySelector('[data-kullanici] .gd-yok')).not.toBeNull();
    expect(dorduncu.querySelector('[data-eslesme]')).toBeNull();
  });

  it('hatırlanan yazılışla eşleşme kendi hapıyla gösterilir', () => {
    const { el, tikla } = kur();
    api.gecmisDoldurmaOnizle.and.returnValue(of(basarili(onizleme([
      satir(5, { eslesme: ProjeMuduruEslesmeTuru.HatirlananYazilis }),
    ], 1))));
    tikla('[data-onizleme-al]');
    expect(el.querySelector('[data-proje="5"] [data-eslesme]')?.textContent?.trim()).toBe('Hatırlanan yazılış');
  });

  it('hap sunucu taraflı durum süzgecidir: ilk sayfadan ister, seçili hap basılı görünür; aynı hap yeniden istemez', () => {
    const { c, el, tikla } = kur();
    tikla('[data-onizleme-al]');
    c.sayfa.set(3);
    tikla('[data-durum="3"]');
    // Süzgeç son taramadan sayfalanır: yenile gönderilmez.
    expect(api.gecmisDoldurmaOnizle.calls.mostRecent().args[0]).toEqual({ sayfa: 1, boyut: 25, durum: 3 });
    expect(el.querySelector('[data-durum="3"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-durum="tumu"]')?.getAttribute('aria-pressed')).toBe('false');
    const cagri = api.gecmisDoldurmaOnizle.calls.count();
    tikla('[data-durum="3"]');
    expect(api.gecmisDoldurmaOnizle.calls.count()).toBe(cagri);
    tikla('[data-durum="tumu"]');
    expect(api.gecmisDoldurmaOnizle.calls.mostRecent().args[0].durum).toBeNull();

    c.sayfaDegisti(2);
    expect(api.gecmisDoldurmaOnizle.calls.mostRecent().args[0]).toEqual({ sayfa: 2, boyut: 25, durum: null });
    c.boyutDegisti(50);
    expect(api.gecmisDoldurmaOnizle.calls.mostRecent().args[0]).toEqual({ sayfa: 1, boyut: 50, durum: null });
  });

  it('atanacak yoksa uygulama kapalıdır', () => {
    const { el, tikla } = kur();
    api.gecmisDoldurmaOnizle.and.returnValue(of(basarili(onizleme([], 0))));
    tikla('[data-onizleme-al]');
    expect(el.querySelector<HTMLButtonElement>('[data-uygula]')!.disabled).toBeTrue();
    expect(el.querySelector('[data-atanacak-yok]')).not.toBeNull();
    expect(el.querySelector('[data-bos]')).not.toBeNull();
  });

  it('uygulama sayılarla onay ister; onay verilmezse istek gitmez, verilirse son planla en fazla 200 proje gönderir', async () => {
    const { fixture, c, el, tikla, uygulananlar } = kur();
    tikla('[data-onizleme-al]');
    expect(el.querySelector('[data-uygula]')?.textContent).toContain('Uygula (en fazla 200 proje)');

    confirm.ask.and.resolveTo(false);
    await c.uygula();
    expect(api.gecmisDoldur).not.toHaveBeenCalled();
    const onay = confirm.ask.calls.mostRecent().args[0];
    expect(onay.message).toContain('<strong>2</strong> projeye');
    expect(onay.message).toContain('<strong>200</strong> proje');
    expect(onay.type).toBe('warning');

    confirm.ask.and.resolveTo(true);
    api.gecmisDoldur.and.returnValue(of(basarili({ guncellenenProje: 2, kalanAtanacak: 0 })));
    await c.uygula();
    fixture.detectChanges();
    expect(api.gecmisDoldur).toHaveBeenCalledOnceWith({ planOzeti: PLAN, enFazlaProje: 200 });
    expect(toast.success).toHaveBeenCalledWith('2 projeye proje müdürü atandı.');
    expect(uygulananlar).toEqual([{ guncellenenProje: 2, kalanAtanacak: 0 }]);
    expect(el.querySelector('[data-guncellenen]')?.textContent?.trim()).toBe('2');
    expect(el.querySelector('[data-tamam]')).not.toBeNull();
    expect(el.querySelector('[data-kalan-devam]')).toBeNull();
  });

  it('kalan atanacak varsa "Kalan N proje" düğmesi önizlemeyi ilk sayfadan yeniden alır', async () => {
    const { fixture, c, el, tikla } = kur();
    tikla('[data-onizleme-al]');
    api.gecmisDoldur.and.returnValue(of(basarili({ guncellenenProje: 200, kalanAtanacak: 57 })));
    await c.uygula();
    fixture.detectChanges();
    expect(el.querySelector('[data-kalan-notu]')).not.toBeNull();
    const dugme = el.querySelector('[data-kalan-devam]')!;
    expect(dugme.textContent?.trim()).toBe('Kalan 57 proje için önizlemeyi yeniden al');

    const yeniPlan = 'c'.repeat(64);
    api.gecmisDoldurmaOnizle.and.returnValue(of(basarili(onizleme(undefined, 57, yeniPlan))));
    tikla('[data-kalan-devam]');
    expect(api.gecmisDoldurmaOnizle.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ sayfa: 1, yenile: true }));
    expect(c.asama()).toBe('onizleme');
    expect(c.onizleme()?.planOzeti).toBe(yeniPlan);
  });

  it('"Kalan N proje" önizlemesi hata alırsa sonuç ve yeniden alma düğmesi kalır; ikinci deneme önizlemeye geçer', async () => {
    const { fixture, c, el, tikla } = kur();
    tikla('[data-onizleme-al]');
    api.gecmisDoldur.and.returnValue(of(basarili({ guncellenenProje: 200, kalanAtanacak: 57 })));
    await c.uygula();
    fixture.detectChanges();

    const sinir = 'Çok sık dışa aktarım isteği gönderildi; biraz sonra yeniden deneyin.';
    api.gecmisDoldurmaOnizle.and.returnValue(of({ isSuccess: false, statusCode: 429, error: sinir }));
    tikla('[data-kalan-devam]');
    expect(el.querySelector('[data-onizleme-hatasi]')?.textContent).toContain(sinir);
    expect(c.asama()).toBe('sonuc');
    expect(el.querySelector('[data-guncellenen]')?.textContent?.trim()).toBe('200');
    const yeniden = el.querySelector<HTMLButtonElement>('[data-kalan-devam]');
    expect(yeniden).withContext('hatadan sonra yeniden alma düğmesi').not.toBeNull();
    expect(yeniden!.disabled).toBeFalse();

    api.gecmisDoldurmaOnizle.and.returnValue(of(basarili(onizleme(undefined, 57, 'd'.repeat(64)))));
    tikla('[data-kalan-devam]');
    expect(el.querySelector('[data-onizleme-hatasi]')).toBeNull();
    expect(c.asama()).toBe('onizleme');
    expect(c.sonuc()).toBeNull();
  });

  it('ilk önizleme hata alırsa girişte "Önizlemeyi al" ile yeniden denenir', () => {
    const { el, tikla } = kur();
    api.gecmisDoldurmaOnizle.and.returnValue(of({ isSuccess: false, statusCode: 500, error: 'Sunucu hatası.' }));
    tikla('[data-onizleme-al]');
    expect(el.querySelector('[data-onizleme-hatasi]')?.textContent).toContain('Sunucu hatası.');
    expect(el.querySelector<HTMLButtonElement>('[data-onizleme-al]')!.disabled).toBeFalse();
  });

  it('409: sunucu mesajı ve iki yol (Tekrar dene, Önizlemeyi yeniden al); tek birincil düğme', async () => {
    const { fixture, c, el, tikla, uygulananlar } = kur();
    tikla('[data-onizleme-al]');
    api.gecmisDoldur.and.returnValue(of({
      isSuccess: false, statusCode: 409, error: 'Önizleme güncel değil; önizlemeyi yeniden alın.',
    }));
    await c.uygula();
    fixture.detectChanges();
    expect(el.querySelector('[data-uygulama-hatasi]')?.textContent).toContain('Önizleme güncel değil');
    expect(el.querySelector('[data-cakisma]')?.textContent).toContain('tekrar deneyebilir');
    // Uygulama kilitlenmez; düğme "Tekrar dene" olur ve tek birincil düğmedir.
    const uygula = el.querySelector<HTMLButtonElement>('[data-uygula]')!;
    expect(uygula.disabled).toBeFalse();
    expect(uygula.textContent?.trim()).toBe('Tekrar dene');
    expect(uygula.classList.contains('tz-btn--primary')).toBeTrue();
    expect(el.querySelector('[data-yeniden-al]')!.classList.contains('tz-btn--primary')).toBeFalse();
    expect(uygulananlar).toEqual([]);

    // Önbellekten gelen sayfa yanıtı hata durumunu kaldırmaz.
    c.sayfaDegisti(2);
    fixture.detectChanges();
    expect(c.cakisma()).toBeTrue();
    expect(el.querySelector('[data-uygulama-hatasi]')).not.toBeNull();

    // Yeniden tarama hatayı kaldırır, düğme yeniden "Uygula" olur.
    tikla('[data-yeniden-al]');
    expect(api.gecmisDoldurmaOnizle.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ sayfa: 1, yenile: true }));
    expect(c.cakisma()).toBeFalse();
    expect(el.querySelector('[data-uygulama-hatasi]')).toBeNull();
    expect(el.querySelector('[data-uygula]')?.textContent).toContain('Uygula (en fazla 200 proje)');
  });

  it('başka doldurma sürerken gelen 409: "Tekrar dene" aynı planı onay sormadan yeniden gönderir', async () => {
    const { fixture, c, el, tikla, uygulananlar } = kur();
    tikla('[data-onizleme-al]');
    const calisiyor = 'Geçmiş doldurma şu an başka bir istekte çalışıyor; biraz sonra tekrar deneyin.';
    api.gecmisDoldur.and.returnValue(of({ isSuccess: false, statusCode: 409, error: calisiyor }));
    await c.uygula();
    fixture.detectChanges();
    expect(confirm.ask).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[data-uygulama-hatasi]')?.textContent).toContain(calisiyor);
    expect(el.querySelector('[data-cakisma]')).not.toBeNull();

    api.gecmisDoldur.and.returnValue(of(basarili({ guncellenenProje: 2, kalanAtanacak: 0 })));
    tikla('[data-uygula]');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(confirm.ask).toHaveBeenCalledTimes(1);
    expect(api.gecmisDoldur.calls.allArgs()).toEqual([
      [{ planOzeti: PLAN, enFazlaProje: 200 }], [{ planOzeti: PLAN, enFazlaProje: 200 }],
    ]);
    expect(c.cakisma()).toBeFalse();
    expect(uygulananlar.length).toBe(1);
    expect(el.querySelector('[data-sonuc]')).not.toBeNull();

    // Önizleme taramasında da aynı 409 gelebilir: önizleme hatası olarak gösterilir.
    api.gecmisDoldurmaOnizle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: calisiyor }));
    c.onizlemeyiAl();
    fixture.detectChanges();
    expect(el.querySelector('[data-onizleme-hatasi]')?.textContent).toContain(calisiyor);
  });

  it('429 ve diğer hatalarda sunucu mesajı gösterilir; önceki önizleme yerinde kalır', async () => {
    const { fixture, c, el, tikla } = kur();
    tikla('[data-onizleme-al]');
    const sinir = 'Çok sık dışa aktarım isteği gönderildi; biraz sonra yeniden deneyin.';
    api.gecmisDoldurmaOnizle.and.returnValue(of({ isSuccess: false, statusCode: 429, error: sinir }));
    tikla('[data-durum="1"]');
    expect(el.querySelector('[data-onizleme-hatasi]')?.textContent).toContain(sinir);
    expect(el.querySelectorAll('[data-proje]').length).toBe(4);

    api.gecmisDoldur.and.returnValue(of({ isSuccess: false, statusCode: 429, error: sinir }));
    await c.uygula();
    fixture.detectChanges();
    expect(el.querySelector('[data-uygulama-hatasi]')?.textContent).toContain(sinir);
    expect(c.cakisma()).toBeFalse();
  });

  it('uygulama sürerken pencere kapanmaz', async () => {
    const { c, kapanma, tikla } = kur();
    tikla('[data-onizleme-al]');
    const bekleyen = new Subject<ApiResult<ProjeMuduruDoldurmaSonucu>>();
    api.gecmisDoldur.and.returnValue(bekleyen);
    await c.uygula();
    expect(c.uygulaniyor()).toBeTrue();
    c.kapat();
    expect(kapanma()).toBe(0);
    bekleyen.next(basarili({ guncellenenProje: 1, kalanAtanacak: 0 }));
    c.kapat();
    expect(kapanma()).toBe(1);
  });
});
