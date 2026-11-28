import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  GridSeferBaglanabilirSuzgeci,
  GridSeferDetayi,
  GridSeferDurum,
  GridSevkKaydi,
  GridSevkKaydiDurum,
  GridSevkPartiTuru,
  PaginatedList,
} from '../../../shared/models/index';
import { ARAMA_GECIKMESI_MS } from '../ortak/tanim-listesi';
import { GridSeferKayitBaglaComponent } from './grid-sefer-kayit-bagla.component';

/** Sentetik sefersiz kayıt; alan adları sunucu sözleşmesidir. */
function kayit(id: number, degerler: Partial<GridSevkKaydi> = {}): GridSevkKaydi {
  return {
    id, projeId: 10, projeNo: 'P-100', projeTipiId: ProjeTipi.Normal, cekiSatiriId: 500 + id, barkodNo: `BRK-${id}`,
    urunAciklama: 'Radyatör', sandikNo: '4', birim: 'Adet', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 6,
    teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-11-27T10:00:00', sevkEden: 'Grid Personeli',
    irsaliyeSonrasiEklendi: false, sefereEklenmeTarihi: null, sefereEkleyen: null,
    ...degerler,
  };
}

function sefer(degerler: Partial<GridSeferDetayi> = {}): GridSeferDetayi {
  return {
    id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yukleniyor, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
    soforAdSoyad: 'Ayşe Örnek', aciklama: null, olusturmaTarihi: '2026-11-27T08:00:00', cikisTarihi: null, projeSayisi: 1,
    kalemSayisi: 1, toplamMiktar: 6, teslimAlinanMiktar: 0, yoldaKalemSayisi: 1, version: 11, iptalGerekcesi: null,
    olusturan: null, cikaran: null, gizliKalemSayisi: 0, kayitlar: [], irsaliyeNo: null, irsaliyeTarihi: null,
    irsaliyeRevizyonNo: 0,
    ...degerler,
  };
}

/** `sayfa`. sayfanın kimlikleri `ilk`ten başlar. */
function sayfaSonucu(sayfa: number, adet: number, ilk: number, toplamSayfa = 2): PaginatedList<GridSevkKaydi> {
  return {
    items: Array.from({ length: adet }, (_, i) => kayit(ilk + i)),
    pageNumber: sayfa, pageSize: adet, totalCount: adet * toplamSayfa, totalPages: toplamSayfa,
    hasPreviousPage: sayfa > 1, hasNextPage: sayfa < toplamSayfa,
  };
}

const CEVIRI: Record<string, string> = {
  'GRID_SEFER.BAGLA_YOLDA_UYARISI': 'Ek: {irsaliye} (Rev. {rev})',
  'GRID_SEFER.BAGLA_YOLDA_UYARISI_NUMARASIZ': 'Ek numarasız (Rev. {rev})',
  'GRID_SEFER.EK_ONAY_BAGLA': '{n} kayıt {irsaliye} <Rev. {rev}>',
  'GRID_SEFER.BAGLA_SECILI': '{n} seçili',
  'GRID_SEFER.BAGLA_SINIR': 'En çok {n}',
  'GRID_SEFER.BAGLA_TAMAM': '{n} bağlandı',
};

describe('GridSeferKayitBaglaComponent', () => {
  let api: jasmine.SpyObj<GridSeferService>;
  let toast: jasmine.SpyObj<ToastService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let fixture: ComponentFixture<GridSeferKayitBaglaComponent>;
  /** Sayfa numarasına göre sunucu yanıtı. */
  let sayfalar: Record<number, PaginatedList<GridSevkKaydi>>;

  function kur(s: GridSeferDetayi = sefer()): GridSeferKayitBaglaComponent {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['baglanabilirKayitlar', 'kayitBagla']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
    api.baglanabilirKayitlar.and.callFake((_id: number, suzgec: GridSeferBaglanabilirSuzgeci) =>
      of({ isSuccess: true, value: sayfalar[suzgec.sayfa ?? 1] }));
    TestBed.configureTestingModule({
      imports: [GridSeferKayitBaglaComponent],
      providers: [
        { provide: GridSeferService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmService, useValue: confirm },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => CEVIRI[a] ?? a } },
      ],
    });
    fixture = TestBed.createComponent(GridSeferKayitBaglaComponent);
    fixture.componentRef.setInput('sefer', s);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const kutular = () => Array.from(kok().querySelectorAll<HTMLInputElement>('[data-kayit-sec]'));
  const sayfaKutusu = () => kok().querySelector<HTMLInputElement>('[data-sayfayi-sec]')!;
  const onay = () => kok().querySelector<HTMLButtonElement>('[data-bagla-onayla]')!;
  const tikla = (kutu: HTMLInputElement) => {
    kutu.click();
    fixture.detectChanges();
  };
  const sonSuzgec = () => api.baglanabilirKayitlar.calls.mostRecent().args;

  beforeEach(() => (sayfalar = { 1: sayfaSonucu(1, 3, 1), 2: sayfaSonucu(2, 3, 11) }));

  it('açılınca seferin kimliğiyle ilk sayfa istenir; satırlar proje, barkod, ürün, sandık, miktar gösterir', () => {
    kur();
    expect(sonSuzgec()).toEqual([45, { arama: '', sayfa: 1, boyut: 25 }]);
    const ilk = kok().querySelector('[data-bagla-kayit]')!;
    expect(Array.from(ilk.querySelectorAll('td')).slice(1, 6).map((td) => td.textContent?.trim()))
      .toEqual(['P-100', 'BRK-1', 'Radyatör', '4', '6 Adet']);
    expect(onay().disabled).withContext('seçim yokken bağla kapalı').toBeTrue();
  });

  it('arama yazma durunca ilk sayfadan gönderilir; kutu 100 karakterle sınırlıdır', fakeAsync(() => {
    const c = kur();
    c.sayfaDegisti(2);
    const aramaKutusu = kok().querySelector<HTMLInputElement>('[data-bagla-arama]')!;
    aramaKutusu.value = 'BRK-1';
    aramaKutusu.dispatchEvent(new Event('input'));
    tick(ARAMA_GECIKMESI_MS);
    expect(sonSuzgec()).toEqual([45, { arama: 'BRK-1', sayfa: 1, boyut: 25 }]);
    expect(aramaKutusu.getAttribute('maxlength')).toBe('100');
  }));

  it('Yükleniyor seferde irsaliye uyarısı yoktur; yola çıkmış seferde irsaliye no ve Rev. N+1 ile uyarılır', () => {
    kur();
    expect(kok().querySelector('[data-bagla-yolda-uyarisi]')).toBeNull();
    TestBed.resetTestingModule();
    kur(sefer({ durum: GridSeferDurum.Yolda, irsaliyeNo: 'IRS-2026-000012', irsaliyeRevizyonNo: 2 }));
    expect(kok().querySelector('[data-bagla-yolda-uyarisi]')?.textContent?.trim()).toBe('Ek: IRS-2026-000012 (Rev. 3)');
    TestBed.resetTestingModule();
    kur(sefer({ durum: GridSeferDurum.Yolda, irsaliyeNo: null, irsaliyeRevizyonNo: 0 }));
    expect(kok().querySelector('[data-bagla-yolda-uyarisi]')?.textContent?.trim())
      .withContext('irsaliye no yoksa ayrı anahtar').toBe('Ek numarasız (Rev. 1)');
  });

  it('Yükleniyor seferde bağlama onay sormadan gider', () => {
    const c = kur();
    api.kayitBagla.and.returnValue(of({ isSuccess: true, value: sefer() }));
    tikla(kutular()[0]);
    void c.bagla();
    expect(confirm.ask).not.toHaveBeenCalled();
    expect(api.kayitBagla).toHaveBeenCalledTimes(1);
  });

  it('yola çıkmış seferde "Sefere bağla"dan önce seçili sayıyla ek onayı istenir; vazgeçilirse istek gitmez', fakeAsync(() => {
    const c = kur(sefer({ durum: GridSeferDurum.Yolda, irsaliyeNo: 'IRS-2026-000012', irsaliyeRevizyonNo: 2 }));
    api.kayitBagla.and.returnValue(of({ isSuccess: true, value: sefer({ version: 12 }) }));
    confirm.ask.and.resolveTo(false);
    tikla(kutular()[0]);
    tikla(kutular()[1]);
    onay().click();
    flushMicrotasks();
    expect(confirm.ask).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      type: 'warning', message: '2 kayıt IRS-2026-000012 &lt;Rev. 3&gt;',
    }));
    expect(api.kayitBagla).not.toHaveBeenCalled();
    expect(c.gonderiliyor()).toBeFalse();
    confirm.ask.and.resolveTo(true);
    onay().click();
    flushMicrotasks();
    expect(api.kayitBagla).toHaveBeenCalledOnceWith(45, { kayitIdler: [1, 2], version: 11 });
  }));

  it('seçim sayfalar arasında korunur; gövde seçilen kimlikler ve seferin sürümüyle gider', () => {
    const c = kur();
    api.kayitBagla.and.returnValue(of({ isSuccess: true, value: sefer({ version: 12 }) }));
    const baglanan: GridSeferDetayi[] = [];
    c.baglandi.subscribe((d) => baglanan.push(d));
    tikla(kutular()[0]);
    tikla(kutular()[2]);
    c.sayfaDegisti(2);
    fixture.detectChanges();
    tikla(kutular()[1]);
    c.sayfaDegisti(1);
    fixture.detectChanges();
    expect(kutular().map((k) => k.checked)).withContext('ilk sayfaya dönünce seçim durur').toEqual([true, false, true]);
    expect(kok().querySelector('[data-bagla-secili]')?.textContent?.trim()).toBe('3 seçili');
    onay().click();
    expect(api.kayitBagla).toHaveBeenCalledOnceWith(45, { kayitIdler: [1, 3, 12], version: 11 });
    expect(toast.success).toHaveBeenCalledOnceWith('3 bağlandı');
    expect(baglanan.map((d) => d.version)).toEqual([12]);
  });

  it('sayfa kutusu sayfayı seçer ya da bırakır; kısmi seçimde sayfayı tamamlar ve işareti seçime göre kurar', () => {
    const c = kur();
    tikla(sayfaKutusu());
    expect(c.seciliSayi()).toBe(3);
    tikla(kutular()[1]);
    expect([sayfaKutusu().checked, sayfaKutusu().indeterminate]).toEqual([false, true]);
    tikla(sayfaKutusu());
    expect([c.seciliSayi(), sayfaKutusu().checked, sayfaKutusu().indeterminate]).toEqual([3, true, false]);
    tikla(sayfaKutusu());
    expect([c.seciliSayi(), sayfaKutusu().checked, sayfaKutusu().indeterminate]).toEqual([0, false, false]);
  });

  it('sınır doluyken kısmi seçili sayfanın kutusu sayfadaki seçimi bırakır (eklenemeyen seçim işaretli kalmaz)', () => {
    sayfalar = { 1: sayfaSonucu(1, 199, 1), 2: sayfaSonucu(2, 3, 1001) };
    const c = kur();
    tikla(sayfaKutusu());
    c.sayfaDegisti(2);
    fixture.detectChanges();
    tikla(kutular()[0]);
    expect([c.seciliSayi(), sayfaKutusu().indeterminate]).toEqual([200, true]);
    tikla(sayfaKutusu());
    expect([c.seciliSayi(), sayfaKutusu().checked, sayfaKutusu().indeterminate]).toEqual([199, false, false]);
  });

  it('en çok 200 kayıt seçilir: sınır dolunca seçilmemiş kutular kapanır ve not çıkar', () => {
    sayfalar = { 1: sayfaSonucu(1, 150, 1), 2: sayfaSonucu(2, 100, 1001) };
    const c = kur();
    tikla(sayfaKutusu());
    c.sayfaDegisti(2);
    fixture.detectChanges();
    tikla(sayfaKutusu());
    expect(c.seciliSayi()).withContext('ikinci sayfadan yalnız 50 eklenir').toBe(200);
    expect(kok().querySelector('[data-bagla-sinir]')?.textContent?.trim()).toBe('En çok 200');
    const kapali = kutular().filter((k) => k.disabled);
    expect([kutular().filter((k) => k.checked).length, kapali.length]).toEqual([50, 50]);
    c.sec(kayit(9999), true);
    expect(c.seciliSayi()).withContext('sınırdan sonra elle de eklenmez').toBe(200);
  });

  it('409 dönerse sunucu mesajı gösterilir ve cakisma verilir (üst ekran yeniler); bağlandı verilmez', () => {
    const c = kur();
    api.kayitBagla.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Sefer arada değişti.' }));
    let cakisma = 0;
    let baglandi = 0;
    c.cakisma.subscribe(() => cakisma++);
    c.baglandi.subscribe(() => baglandi++);
    tikla(kutular()[0]);
    onay().click();
    expect(toast.error).toHaveBeenCalledOnceWith('Sefer arada değişti.');
    expect([cakisma, baglandi]).toEqual([1, 0]);
  });

  it('400 doğrulama hatası pencerede kalır (seçim korunur), cakisma verilmez', () => {
    const c = kur();
    api.kayitBagla.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'En çok 200 kayıt bağlanabilir.' }));
    let cakisma = 0;
    c.cakisma.subscribe(() => cakisma++);
    tikla(kutular()[0]);
    onay().click();
    fixture.detectChanges();
    expect(kok().querySelector('[data-bagla-hatasi]')?.textContent?.trim()).toBe('En çok 200 kayıt bağlanabilir.');
    expect([cakisma, c.seciliSayi()]).toEqual([0, 1]);
  });

  it('400 sonrası liste yeniden çekilir; bu sayfadan seçilip artık listede olmayan kayıt düşer, diğer sayfanın seçimi kalır', () => {
    const c = kur();
    c.sayfaDegisti(2);
    fixture.detectChanges();
    tikla(kutular()[1]);
    c.sayfaDegisti(1);
    fixture.detectChanges();
    tikla(kutular()[0]);
    tikla(kutular()[2]);
    api.kayitBagla.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'Kayıt 3 artık bağlanamaz.' }));
    sayfalar[1] = { ...sayfalar[1], items: sayfalar[1].items.filter((k) => k.id !== 3) };
    const cagri = api.baglanabilirKayitlar.calls.count();
    onay().click();
    fixture.detectChanges();
    expect(api.baglanabilirKayitlar.calls.count()).toBe(cagri + 1);
    expect(Array.from(c.secilenler().keys())).toEqual([12, 1]);
    expect(kok().querySelector('[data-bagla-hatasi]')?.textContent?.trim()).toBe('Kayıt 3 artık bağlanamaz.');
  });

  it('boş sonuçta aramaya göre açıklama seçilir', fakeAsync(() => {
    sayfalar = { 1: { ...sayfaSonucu(1, 0, 1, 0), totalCount: 0 } };
    const c = kur();
    expect(kok().querySelector('[data-bagla-bos]')?.textContent?.trim()).toBe('GRID_SEFER.BAGLA_BOS_ACIKLAMA');
    c.aramaYazildi('yok');
    tick(ARAMA_GECIKMESI_MS);
    fixture.detectChanges();
    expect(kok().querySelector('[data-bagla-bos]')?.textContent?.trim()).toBe('GRID_SEFER.BAGLA_BOS_ARAMA');
  }));

  it('Esc pencereyi kapatma isteği verir; istek sürerken kapanmaz', () => {
    const c = kur();
    let kapandi = 0;
    c.kapandi.subscribe(() => kapandi++);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(kapandi).toBe(1);
    c.gonderiliyor.set(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(kapandi).toBe(1);
  });
});
