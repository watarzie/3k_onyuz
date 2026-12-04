import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';
import { Birim } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult } from '../../models/common.model';
import { SandikMalzemeListesiDto } from '../../models/sandik-malzeme.model';
import { SandikMalzemeleriComponent } from './sandik-malzemeleri.component';

describe('Sandık malzemeleri bileşeni (C-19)', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let toast: jasmine.SpyObj<ToastService>;
  let yazabilir: boolean;
  let liste: SandikMalzemeListesiDto;

  const yeniListe = (degerler: Partial<SandikMalzemeListesiDto> = {}): SandikMalzemeListesiDto => ({
    sandikId: 30, projeId: 10, sandikNo: '7', duzenlenebilir: true, duzenlenemezNedeni: null, kaliteOnayli: false,
    surum: 'S1',
    satirlar: [
      { id: 11, malzemeAdi: 'Çivi', birimId: Birim.Kg, birimAdi: 'Kg', miktar: 1.25, aciklama: null, sira: 1 },
      { id: 12, malzemeAdi: 'Kontrplak 18 mm', birimId: Birim.Metrekare, birimAdi: 'Metrekare', miktar: 4, aciklama: 'kapak', sira: 2 },
    ],
    ...degerler,
  });

  beforeEach(() => {
    yazabilir = true;
    liste = yeniListe();
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['getMalzemeler', 'malzemeleriKaydet', 'malzemeAdlari']);
    sandikApi.getMalzemeler.and.callFake(() => of({ isSuccess: true, value: structuredClone(liste) }));
    sandikApi.malzemeAdlari.and.returnValue(of({ isSuccess: true, value: ['Çivi', 'Çember'] }));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);
    TestBed.configureTestingModule({
      imports: [SandikMalzemeleriComponent],
      providers: [
        { provide: SandikService, useValue: sandikApi },
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionService,
          useValue: {
            hasAccess: (kod: string) => kod === YETKI.SANDIK.MALZEME_KULLANIMI,
            canWrite: (kod: string) => kod === YETKI.SANDIK.MALZEME_KULLANIMI && yazabilir,
          },
        },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(sandikId = 30) {
    const fixture = TestBed.createComponent(SandikMalzemeleriComponent);
    fixture.componentRef.setInput('sandikId', sandikId);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const kaydedilen: SandikMalzemeListesiDto[] = [];
    c.kaydedildi.subscribe(l => kaydedilen.push(l));
    return { fixture, c, el: fixture.nativeElement as HTMLElement, kaydedilen };
  }

  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  function yaz(giris: HTMLInputElement | HTMLSelectElement, deger: string) {
    giris.value = deger;
    giris.dispatchEvent(new Event(giris instanceof HTMLSelectElement ? 'change' : 'input'));
  }

  it('R izniyle salt okunur tablo: ad, miktar (Türkçe biçim), birim, açıklama; düzenleme denetimi yok', () => {
    yazabilir = false;
    const { el } = render();
    expect(sandikApi.getMalzemeler).toHaveBeenCalledOnceWith(30);
    const satirlar = Array.from(el.querySelectorAll('tbody tr'));
    expect(satirlar.map(s => Array.from(s.querySelectorAll('td')).map(td => metin(td)))).toEqual([
      ['1', 'Çivi', '1,25', 'Kg', '—'],
      ['2', 'Kontrplak 18 mm', '4', 'Metrekare', 'kapak'],
    ]);
    expect(el.querySelector('input, select')).toBeNull();
    expect(el.querySelector('.smz-kaydet')).toBeNull();
    expect(el.querySelector('.smz-satir-ekle')).toBeNull();
    expect(sandikApi.malzemeAdlari).not.toHaveBeenCalled();
  });

  it('W izni olsa da sunucu düzenlemeye kapattıysa (kalite onaylı) salt okunur ve nedeni gösterir', () => {
    liste = yeniListe({
      duzenlenebilir: false, kaliteOnayli: true,
      duzenlenemezNedeni: 'Kalite onaylı sandığın malzemesi değiştirilemez; önce kalite onayını kaldırın.',
    });
    const { el } = render();
    expect(metin(el.querySelector('.smz-not'))).toContain('önce kalite onayını kaldırın');
    expect(metin(el.querySelector('.smz-hap--onayli'))).toBe('Kalite onaylı');
    expect(el.querySelector('input')).toBeNull();
    expect(el.querySelector('.smz-kaydet')).toBeNull();
  });

  it('boş liste R ile boş durumu gösterir', () => {
    liste = yeniListe({ satirlar: [] });
    yazabilir = false;
    const { el } = render();
    expect(metin(el.querySelector('.smz-bos strong'))).toBe('Malzeme girilmemiş');
    expect(metin(el.querySelector('.smz-hap'))).toBe('0 malzeme');
  });

  it('boş liste W ile satır eklemeye yönlendirir; değişiklik yokken Kaydet kapalıdır', () => {
    liste = yeniListe({ satirlar: [] });
    const { el } = render();
    expect(metin(el.querySelector('.smz-bos-satir'))).toContain('Satır ekle');
    expect(el.querySelector<HTMLButtonElement>('.smz-kaydet')!.disabled).toBeTrue();
  });

  it('yükleme hatası mesajı ve "Tekrar dene" listeyi yeniden ister', () => {
    sandikApi.getMalzemeler.and.returnValues(
      of({ isSuccess: false, error: 'Sandık bulunamadı. · Takip: abc-123', statusCode: 404 } as ApiResult<SandikMalzemeListesiDto>),
      of({ isSuccess: true, value: structuredClone(liste) }),
    );
    const { fixture, el } = render();
    expect(metin(el.querySelector('.smz-bos--hata'))).toContain('Sandık bulunamadı. · Takip: abc-123');
    el.querySelector<HTMLButtonElement>('.smz-tekrar')!.click();
    fixture.detectChanges();
    expect(sandikApi.getMalzemeler).toHaveBeenCalledTimes(2);
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('satır ekler, düzenler, siler ve bütün listeyi sürümüyle kaydeder', () => {
    const kaydedilmis = yeniListe({
      surum: 'S2',
      satirlar: [
        { id: 12, malzemeAdi: 'Kontrplak 18 mm', birimId: Birim.Metrekare, birimAdi: 'Metrekare', miktar: 4.5, aciklama: 'kapak', sira: 1 },
        { id: 13, malzemeAdi: 'Koli bandı', birimId: Birim.Metre, birimAdi: 'Metre', miktar: 30, aciklama: null, sira: 2 },
      ],
    });
    sandikApi.malzemeleriKaydet.and.returnValue(of({ isSuccess: true, value: kaydedilmis }));
    const { fixture, c, el, kaydedilen } = render();
    expect(el.querySelector<HTMLButtonElement>('.smz-kaydet')!.disabled).toBeTrue();

    // 1. satırı sil, 2. satırın miktarını değiştir, yeni satır ekle.
    el.querySelectorAll<HTMLButtonElement>('.smz-sil')[0].click();
    fixture.detectChanges();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="12"] .smz-miktar-giris')!, '4,5');
    el.querySelector<HTMLButtonElement>('.smz-satir-ekle')!.click();
    fixture.detectChanges();
    const yeni = el.querySelectorAll('tbody tr')[1];
    yaz(yeni.querySelector<HTMLInputElement>('.smz-ad')!, '  Koli bandı ');
    yaz(yeni.querySelector<HTMLInputElement>('.smz-miktar-giris')!, '30');
    yaz(yeni.querySelector<HTMLSelectElement>('.smz-birim-secim')!, yeni.querySelector<HTMLSelectElement>('.smz-birim-secim')!
      .options[Birim.Metre].value);
    fixture.detectChanges();
    expect(c.degisti()).toBeTrue();

    el.querySelector<HTMLButtonElement>('.smz-kaydet')!.click();
    fixture.detectChanges();

    expect(sandikApi.malzemeleriKaydet).toHaveBeenCalledOnceWith(30, {
      surum: 'S1',
      satirlar: [
        { id: 12, malzemeAdi: 'Kontrplak 18 mm', birimId: Birim.Metrekare, miktar: 4.5, aciklama: 'kapak' },
        { id: null, malzemeAdi: 'Koli bandı', birimId: Birim.Metre, miktar: 30, aciklama: null },
      ],
    });
    expect(toast.success).toHaveBeenCalledWith('Sandık 7 malzeme listesi kaydedildi.');
    expect(kaydedilen).toEqual([kaydedilmis]);
    expect(c.liste()!.surum).toBe('S2');
    expect(c.degisti()).toBeFalse();
  });

  it('istemci denetimi: hatalı satırları numarasıyla gösterir, sunucuya göndermez; düzeltilince bulgu kalkar', () => {
    const { fixture, el } = render();
    el.querySelector<HTMLButtonElement>('.smz-satir-ekle')!.click();
    fixture.detectChanges();
    const yeni = el.querySelectorAll('tbody tr')[2];
    yaz(yeni.querySelector<HTMLInputElement>('.smz-ad')!, 'çivi');
    yaz(yeni.querySelector<HTMLInputElement>('.smz-miktar-giris')!, '1,123456');
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('.smz-kaydet')!.click();
    fixture.detectChanges();

    expect(sandikApi.malzemeleriKaydet).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Malzeme listesi kaydedilemedi.');
    expect(Array.from(el.querySelectorAll('.smz-hatalar li')).map(metin)).toEqual(['Satır 3: Geçerli bir birim seçin.']);
    expect(yeni.classList).toContain('is-hatali');
    expect(yeni.querySelector('.smz-ad')!.getAttribute('aria-invalid')).toBe('true');

    yaz(yeni.querySelector<HTMLSelectElement>('.smz-birim-secim')!, yeni.querySelector<HTMLSelectElement>('.smz-birim-secim')!
      .options[Birim.Kg].value);
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('.smz-hatalar li')).map(metin)).toEqual([
      'Satır 3: Kullanılan miktar en fazla 4 ondalık basamak olabilir.',
    ]);

    yaz(yeni.querySelector<HTMLInputElement>('.smz-miktar-giris')!, '2');
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('.smz-hatalar li')).map(metin)).toEqual([
      'Satır 3: Aynı malzeme ve birim bir kez girilir (çivi).',
    ]);
  });

  it('409 (eski sürüm): sunucu mesajı, taslak korunur, "Güncel listeyi yükle" listeyi yeniden kurar', () => {
    sandikApi.malzemeleriKaydet.and.returnValue(of({
      isSuccess: false, statusCode: 409,
      error: 'Sandığın malzeme listesi bu sırada başka bir kullanıcı tarafından değiştirildi; ekranı yenileyip tekrar deneyin.',
    } as ApiResult<SandikMalzemeListesiDto>));
    const { fixture, c, el } = render();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.smz-kaydet')!.click();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith(jasmine.stringContaining('başka bir kullanıcı'));
    expect(el.querySelector('.smz-not--uyari')).not.toBeNull();
    expect(c.taslak()[0].miktar).toBe('2');

    liste = yeniListe({ surum: 'S9' });
    el.querySelector<HTMLButtonElement>('.smz-guncel-yukle')!.click();
    fixture.detectChanges();
    expect(c.liste()!.surum).toBe('S9');
    expect(c.taslak()[0].miktar).toBe('1,25');
    expect(el.querySelector('.smz-not--uyari')).toBeNull();
  });

  it('400 (ör. pencere açıkken kalite onaylandı): mesaj kalıcı notta, taslak korunur, güncel liste yüklenebilir', () => {
    const mesaj = 'Kalite onaylı sandığın malzemesi değiştirilemez; önce kalite onayını kaldırın. · Takip: t-400';
    sandikApi.malzemeleriKaydet.and.returnValue(of({
      isSuccess: false, statusCode: 400, error: mesaj,
    } as ApiResult<SandikMalzemeListesiDto>));
    const { fixture, c, el, kaydedilen } = render();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.smz-kaydet')!.click();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith(mesaj);
    expect(toast.success).not.toHaveBeenCalled();
    expect(kaydedilen).toEqual([]);
    expect(c.liste()!.surum).toBe('S1');
    expect(c.kayitReddi()).toEqual({ tur: 'reddedildi', sunucuMesaji: mesaj });
    const not = el.querySelector('.smz-not--uyari')!;
    expect(metin(not.querySelector('.smz-red-mesaji'))).toBe(mesaj);
    expect(metin(not)).toContain('güncel listeyi yükleyene kadar ekranda kalır');
    // Taslak kendiliğinden atılmaz; kullanıcı isterse yeniden kaydetmeyi de deneyebilir.
    expect(c.taslak()[0].miktar).toBe('2');
    expect(c.degisti()).toBeTrue();

    liste = yeniListe({
      surum: 'S5', duzenlenebilir: false, kaliteOnayli: true,
      duzenlenemezNedeni: 'Kalite onaylı sandığın malzemesi değiştirilemez; önce kalite onayını kaldırın.',
    });
    el.querySelector<HTMLButtonElement>('.smz-guncel-yukle')!.click();
    fixture.detectChanges();
    expect(c.liste()!.surum).toBe('S5');
    expect(c.kayitReddi()).toBeNull();
    expect(el.querySelector('.smz-not--uyari')).toBeNull();
    expect(el.querySelector('input')).toBeNull();
  });

  it('başka hata kodlarında (ör. 403, 500) "Güncel listeyi yükle" notu açılmaz', () => {
    sandikApi.malzemeleriKaydet.and.returnValues(
      of({ isSuccess: false, statusCode: 403, error: 'Yetkiniz yok.' } as ApiResult<SandikMalzemeListesiDto>),
      of({ isSuccess: false, statusCode: 500, error: 'Sunucu hatası.' } as ApiResult<SandikMalzemeListesiDto>),
    );
    const { fixture, c, el } = render();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.detectChanges();
    c.kaydet();
    c.kaydet();
    fixture.detectChanges();
    expect(toast.error.calls.allArgs()).toEqual([['Yetkiniz yok.'], ['Sunucu hatası.']]);
    expect(c.kayitReddi()).toBeNull();
    expect(el.querySelector('.smz-not--uyari')).toBeNull();
  });

  it('202 (onaya alındı): bilgi verir; başarı mesajı, liste yenileme ve olay yok', () => {
    sandikApi.malzemeleriKaydet.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } } as
      unknown as ApiResult<SandikMalzemeListesiDto>));
    const { fixture, c, el, kaydedilen } = render();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.smz-kaydet')!.click();

    expect(toast.info).toHaveBeenCalledWith('Malzeme listesi değişikliği yetkili onayına gönderildi.');
    expect(toast.success).not.toHaveBeenCalled();
    expect(kaydedilen).toEqual([]);
    expect(sandikApi.getMalzemeler).toHaveBeenCalledTimes(1);
    expect(c.liste()!.surum).toBe('S1');
  });

  it('kaydederken alanlar kilitlenir ve ikinci istek gönderilmez', () => {
    const cevap = new Subject<ApiResult<SandikMalzemeListesiDto>>();
    sandikApi.malzemeleriKaydet.and.returnValue(cevap as Observable<ApiResult<SandikMalzemeListesiDto>>);
    const { fixture, c, el } = render();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.detectChanges();
    c.kaydet();
    c.kaydet();
    fixture.detectChanges();
    expect(sandikApi.malzemeleriKaydet).toHaveBeenCalledTimes(1);
    expect(el.querySelector<HTMLFieldSetElement>('.smz-fieldset')!.disabled).toBeTrue();
    cevap.next({ isSuccess: true, value: yeniListe({ surum: 'S2' }) });
    fixture.detectChanges();
    expect(el.querySelector<HTMLFieldSetElement>('.smz-fieldset')!.disabled).toBeFalse();
  });

  it('liste yeniden yüklenirken alanlar ve düğmeler kilitlidir', () => {
    const yukleme = new Subject<ApiResult<SandikMalzemeListesiDto>>();
    const { fixture, c, el } = render();
    sandikApi.getMalzemeler.and.returnValue(yukleme as Observable<ApiResult<SandikMalzemeListesiDto>>);
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.detectChanges();
    c.yenile();
    fixture.detectChanges();

    expect(c.yukleniyor()).toBeTrue();
    expect(el.querySelector<HTMLFieldSetElement>('.smz-fieldset')!.disabled).toBeTrue();
    expect(el.querySelector<HTMLButtonElement>('.smz-satir-ekle')!.disabled).toBeTrue();
    expect(el.querySelector<HTMLButtonElement>('.smz-kaydet')!.disabled).toBeTrue();
    expect(el.querySelector<HTMLButtonElement>('.smz-geri-al')!.disabled).toBeTrue();
    c.kaydet();
    c.satirEkle();
    expect(sandikApi.malzemeleriKaydet).not.toHaveBeenCalled();
    expect(c.taslak().length).toBe(2);

    yukleme.next({ isSuccess: true, value: yeniListe({ surum: 'S3' }) });
    fixture.detectChanges();
    expect(el.querySelector<HTMLFieldSetElement>('.smz-fieldset')!.disabled).toBeFalse();
    expect(el.querySelector<HTMLButtonElement>('.smz-satir-ekle')!.disabled).toBeFalse();
  });

  it('Kaydet varsayılan olarak birincil düğmedir; birincilKaydet=false ile düz düğme olur', () => {
    const { fixture, el } = render();
    const kaydet = () => el.querySelector<HTMLButtonElement>('.smz-kaydet')!;
    expect(kaydet().classList).toContain('tz-btn--primary');

    fixture.componentRef.setInput('birincilKaydet', false);
    fixture.detectChanges();
    expect(kaydet().classList).toContain('tz-btn');
    expect(kaydet().classList).not.toContain('tz-btn--primary');
  });

  it('dışarıdan kilit (gömülü olduğu pencerede işlem sürüyor): alanlar ve Kaydet kapalı, kaydetmez', () => {
    const { fixture, c, el } = render();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.componentRef.setInput('kilit', true);
    fixture.detectChanges();

    expect(c.degisti()).toBeTrue();
    expect(el.querySelector<HTMLFieldSetElement>('.smz-fieldset')!.disabled).toBeTrue();
    expect(el.querySelector<HTMLButtonElement>('.smz-kaydet')!.disabled).toBeTrue();
    expect(el.querySelector<HTMLButtonElement>('.smz-satir-ekle')!.disabled).toBeTrue();
    c.kaydet();
    expect(sandikApi.malzemeleriKaydet).not.toHaveBeenCalled();

    fixture.componentRef.setInput('kilit', false);
    fixture.detectChanges();
    expect(el.querySelector<HTMLButtonElement>('.smz-kaydet')!.disabled).toBeFalse();
  });

  it('100 satır sınırında "Satır ekle" kapanır ve nedenini söyler; satır silinince açılır', () => {
    liste = yeniListe({
      satirlar: Array.from({ length: 100 }, (_, i) => ({
        id: i + 1, malzemeAdi: `M${i + 1}`, birimId: Birim.Adet, birimAdi: 'Adet', miktar: 1, aciklama: null, sira: i + 1,
      })),
    });
    const { fixture, c, el } = render();
    const ekle = el.querySelector<HTMLButtonElement>('.smz-satir-ekle')!;
    expect(ekle.disabled).toBeTrue();
    expect(ekle.getAttribute('title')).toBe('Bir sandığa en fazla 100 malzeme satırı girilebilir.');
    c.satirEkle();
    expect(c.taslak().length).toBe(100);

    el.querySelector<HTMLButtonElement>('.smz-sil')!.click();
    fixture.detectChanges();
    expect(ekle.disabled).toBeFalse();
    expect(ekle.hasAttribute('title')).toBeFalse();
  });

  it('ad ya da açıklamada kontrol karakteri satır numarasıyla bildirilir, sunucuya gönderilmez', () => {
    const { fixture, c, el } = render();
    c.satirGuncelle(12, 'aciklama', 'kapak\tüst');
    fixture.detectChanges();
    c.kaydet();
    fixture.detectChanges();
    expect(sandikApi.malzemeleriKaydet).not.toHaveBeenCalled();
    expect(Array.from(el.querySelectorAll('.smz-hatalar li')).map(metin)).toEqual([
      'Satır 2: Malzeme adı ve açıklama satır sonu ya da kontrol karakteri içeremez.',
    ]);
  });

  it('kayıt sürerken bileşen kapanırsa yanıt işlenmez (abonelik bileşenle biter)', () => {
    const cevap = new Subject<ApiResult<SandikMalzemeListesiDto>>();
    sandikApi.malzemeleriKaydet.and.returnValue(cevap as Observable<ApiResult<SandikMalzemeListesiDto>>);
    const { fixture, c, el, kaydedilen } = render();
    yaz(el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-miktar-giris')!, '2');
    fixture.detectChanges();
    c.kaydet();
    expect(cevap.observed).toBeTrue();
    fixture.destroy();
    expect(cevap.observed).toBeFalse();
    cevap.next({ isSuccess: true, value: yeniListe({ surum: 'S2' }) });
    expect(toast.success).not.toHaveBeenCalled();
    expect(kaydedilen).toEqual([]);
  });

  it('"Değişiklikleri geri al" taslağı kayıtlı listeye döndürür', () => {
    const { fixture, c, el } = render();
    el.querySelectorAll<HTMLButtonElement>('.smz-sil')[1].click();
    fixture.detectChanges();
    expect(c.degisti()).toBeTrue();
    el.querySelector<HTMLButtonElement>('.smz-geri-al')!.click();
    fixture.detectChanges();
    expect(c.degisti()).toBeFalse();
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('ad önerisi: yazılan metinle sunucudan (W) istenir ve öneri listesine yazılır', fakeAsync(() => {
    const { fixture, el } = render();
    const ad = el.querySelector<HTMLInputElement>('[data-satir="11"] .smz-ad')!;
    yaz(ad, 'Çi');
    tick(250);
    fixture.detectChanges();
    expect(sandikApi.malzemeAdlari).toHaveBeenCalledWith('Çi');
    const listeId = ad.getAttribute('list')!;
    expect(Array.from(el.querySelectorAll(`datalist[id="${listeId}"] option`)).map(o => (o as HTMLOptionElement).value))
      .toEqual(['Çivi', 'Çember']);
  }));

  it('sandık değişince yeni sandığın listesi yüklenir', () => {
    const { fixture } = render(30);
    fixture.componentRef.setInput('sandikId', 31);
    fixture.detectChanges();
    expect(sandikApi.getMalzemeler.calls.allArgs()).toEqual([[30], [31]]);
  });
});
