import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmOptions, ConfirmService } from '../../../core/services/confirm.service';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  ApiResult,
  GridEklenebilirSefer,
  GridIrsaliyeEngeli,
  GridSahaUrunDto,
  GridSeferDetayi,
  GridSeferDurum,
  GridSevkKaydiDurum,
  GridSevkPartiTuru,
} from '../../../shared/models/index';
import {
  BOS_SEPET, IrsaliyeSepeti, sepetKayitMiktariYaz, sepetMiktariYaz, sepeteKayitEkle, sepeteSatirEkle,
} from '../ortak/irsaliye-sepeti';
import { IrsaliyeKipi, IrsaliyePenceresiComponent } from './irsaliye-penceresi.component';

function satir(id: number, ek: Partial<GridSahaUrunDto> = {}): GridSahaUrunDto {
  return {
    cekiSatiriId: id, projeId: 10, projeNo: 'PA-10', projeTipiId: ProjeTipi.Normal, musteri: 'M', sandikNo: '4', siraNo: id,
    barkodNo: `B-${id}`, aciklama: `Ürün ${id}`, birim: 'Adet', istenenAdet: 10, gridGelenAdet: 10, trafoSevkAdet: 0,
    ucKGelenMiktar: 0, yoldakiMiktar: 0, griddeBekleyenMiktar: 10, gridDurumuId: 8, gridDurumuMetni: 'Tam Geldi',
    gridSevkDurumuId: 1, gridSevkDurumuMetni: 'Bekliyor', sahayaAktarildiMi: false, irsaliyeyeGirebilirMiktar: 10,
    irsaliyeEngeli: null, irsaliyesizYoldaMiktar: 0, aktifSevkSeferleri: [], irsaliyesizKayitIdler: [],
    irsaliyesizKayitlar: [], ...ek,
  };
}

/** PA-10: satır 1 (2,5 Adet + irsaliyesiz kayıt 7, 3 Adet); PA-11: satır 2 (4 Set). */
function sepet(): IrsaliyeSepeti {
  let s = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7] }), 'tr');
  s = sepeteSatirEkle(s, satir(2, { projeId: 11, projeNo: 'PA-11', projeTipiId: ProjeTipi.Saha, birim: 'Set', irsaliyeyeGirebilirMiktar: 4 }), 'tr');
  return sepetMiktariYaz(s, 1, '2,5');
}

/**
 * GN-43: satır 1'in irsaliyesiz kaydı 7 (3 Adet) miktarıyla bilinir ve 1,5'i gönderilir; listeden eklenen kayıt 12'nin
 * (2 Set) tamamı gider.
 */
function kismiSepet(): IrsaliyeSepeti {
  let s = sepeteSatirEkle(BOS_SEPET, satir(1, {
    irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7], irsaliyesizKayitlar: [{ kayitId: 7, miktar: 3 }],
  }), 'tr');
  s = sepetMiktariYaz(s, 1, '2,5');
  s = sepeteKayitEkle(s, {
    id: 12, projeId: 11, projeNo: 'PA-11', projeTipiId: ProjeTipi.Saha, cekiSatiriId: 912, barkodNo: 'K-12',
    urunAciklama: 'Kayıt 12', sandikNo: '2', birim: 'Set', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 2,
    teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-12-01T10:00:00', sevkEden: 'Grid',
    irsaliyeSonrasiEklendi: false, sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: null,
  });
  return sepetKayitMiktariYaz(s, 7, '1,5');
}

const DETAY: GridSeferDetayi = {
  id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yolda, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
  soforAdSoyad: 'Ayşe Örnek', aciklama: null, olusturmaTarihi: '2026-12-03T10:00:00', cikisTarihi: '2026-12-03T10:00:00',
  projeSayisi: 2, kalemSayisi: 2, toplamMiktar: 9.5, teslimAlinanMiktar: 0, yoldaKalemSayisi: 2, version: 1,
  irsaliyeNo: 'IRS-2026-000045', irsaliyeTarihi: '2026-12-03T10:00:00', irsaliyeRevizyonNo: 0, iptalGerekcesi: null,
  olusturan: 'Grid', cikaran: 'Grid', gizliKalemSayisi: 0, kayitlar: [], ekRevizyonlari: [],
};

const EKLENEBILIR: GridEklenebilirSefer[] = [
  { id: 40, seferNo: 'GS-2026-000040', irsaliyeNo: 'IRS-2026-<b>40</b>', irsaliyeRevizyonNo: 1, aracPlaka: '35 KLM 77',
    soforAdSoyad: 'Ali Yolcu', cikisTarihi: '2026-11-27T11:30:00', version: 9 },
  { id: 41, seferNo: 'GS-2026-000041', irsaliyeNo: 'IRS-2026-000041', irsaliyeRevizyonNo: 0, aracPlaka: '06 XYZ 987',
    soforAdSoyad: 'Veli Şoför', cikisTarihi: '2026-11-30T08:00:00', version: 3 },
];

/** Yer tutuculu metinler; diğer anahtarlar olduğu gibi döner. */
const CEVIRI: Record<string, string> = { 'GRID_SAHA.IRS_EK_ONAY': '{n} kalem {irsaliye} Rev. {rev}' };

describe('IrsaliyePenceresiComponent', () => {
  let api: jasmine.SpyObj<GridSeferService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<IrsaliyePenceresiComponent>;
  let erisim: Set<string>;
  let tamamlanan: GridSeferDetayi[];
  let engellenen: GridIrsaliyeEngeli[][];
  let cakisma: number;
  let kapandi: number;
  let yasak: number;
  let bilinmeyen: number;
  let indirilen: string[];
  /** Üst ekranın anahtar sağlayıcısı: çağrılar kaydedilir; aynı parmak izi aynı anahtarı alır. */
  let saglayici: jasmine.Spy;

  function kur(kip: IrsaliyeKipi, s: IrsaliyeSepeti = sepet(), kilitli = false): IrsaliyePenceresiComponent {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', [
      'secenekler', 'eklenebilirSeferler', 'irsaliyeOlustur', 'irsaliyeyeEkle', 'irsaliyeExcel', 'irsaliye', 'downloadErrorMessage',
    ]);
    api.secenekler.and.returnValue(of({
      isSuccess: true, value: { araclar: [{ id: 3, plakaGosterim: '34 ABC 123' }], soforler: [{ id: 7, adSoyad: 'Ayşe Örnek' }] },
    }));
    api.eklenebilirSeferler.and.returnValue(of({ isSuccess: true, value: EKLENEBILIR }));
    api.irsaliyeExcel.and.returnValue(of(new HttpResponse({ body: new Blob(['x']) })));
    api.irsaliye.and.returnValue(of(new HttpResponse({
      body: new Blob(['%PDF']), headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="Irsaliye_IRS.pdf"' }),
    })));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);
    TestBed.configureTestingModule({
      imports: [IrsaliyePenceresiComponent],
      providers: [
        provideRouter([]),
        { provide: GridSeferService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
        { provide: PermissionService, useValue: { hasAccess: (kod: string) => erisim.has(kod), canWrite: () => true } },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => CEVIRI[a] ?? a } },
      ],
    });
    fixture = TestBed.createComponent(IrsaliyePenceresiComponent);
    fixture.componentRef.setInput('kip', kip);
    fixture.componentRef.setInput('sepet', s);
    fixture.componentRef.setInput('kilitli', kilitli);
    const anahtarlar = new Map<string, string>();
    saglayici = jasmine.createSpy('anahtarSaglayici').and.callFake((k: IrsaliyeKipi, g: unknown) => {
      const iz = JSON.stringify([k, g]);
      if (!anahtarlar.has(iz)) anahtarlar.set(iz, `anahtar-${anahtarlar.size + 1}`);
      return anahtarlar.get(iz)!;
    });
    fixture.componentRef.setInput('anahtarSaglayici', saglayici);
    tamamlanan = [];
    yasak = 0;
    bilinmeyen = 0;
    engellenen = [];
    cakisma = 0;
    kapandi = 0;
    fixture.componentInstance.tamamlandi.subscribe((d) => tamamlanan.push(d));
    fixture.componentInstance.engellendi.subscribe((e) => engellenen.push(e));
    fixture.componentInstance.cakisma.subscribe(() => cakisma++);
    fixture.componentInstance.kapandi.subscribe(() => kapandi++);
    fixture.componentInstance.yasaklandi.subscribe(() => yasak++);
    fixture.componentInstance.sonucuBilinmiyor.subscribe(() => bilinmeyen++);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const tikla = (secici: string) => {
    kok().querySelector<HTMLElement>(secici)!.click();
    fixture.detectChanges();
  };
  const metinler = (secici: string) => Array.from(kok().querySelectorAll(secici)).map((e) => e.textContent?.replace(/\s+/g, ' ').trim());

  beforeEach(() => {
    erisim = new Set([YETKI.GRID_NAKLIYE.GRID_SEFERLERI]);
    indirilen = [];
    spyOn(URL, 'createObjectURL').and.returnValue('blob:irsaliye');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      indirilen.push(this.download);
    });
  });

  describe('yeni irsaliye', () => {
    it('özet proje proje kalem sayısı ve birim bazında toplam gösterir; seçenekler bir kez istenir', () => {
      kur('yeni');
      expect(api.secenekler).toHaveBeenCalledTimes(1);
      const hucreler = (secici: string) => Array.from(kok().querySelectorAll<HTMLTableRowElement>(secici))
        .map((tr) => Array.from(tr.cells).map((td) => td.textContent?.replace(/\s+/g, ' ').trim()));
      expect(hucreler('[data-ozet-proje]')).toEqual([['PA-10Normal', '1', '5,5 Adet'], ['PA-11Saha', '1', '4 Set']]);
      expect(metinler('[data-ozet-proje] small')).withContext('proje tipi ayrı etiket').toEqual(['Normal', 'Saha']);
      expect(hucreler('[data-ozet-toplam]')).toEqual([['GRID_SAHA.IRS_TOPLAM', '2', '5,5 Adet · 4 Set']]);
    });

    it('araç ve şoför seçilmeden gönderilmez', () => {
      kur('yeni');
      tikla('[data-gonder]');
      expect(api.irsaliyeOlustur).not.toHaveBeenCalled();
      expect(metinler('.tp-alan-hatasi')).toEqual(['GRID_SEFER.HATA_ARAC_ZORUNLU', 'GRID_SEFER.HATA_SOFOR_ZORUNLU']);
    });

    it('gövde: üst ekranın tekrar anahtarı, araç, şoför, açıklama (boşsa null), kalemler ve kayıt kimlikleri', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: DETAY }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(api.irsaliyeOlustur).toHaveBeenCalledOnceWith({
        islemAnahtari: 'anahtar-1', aracId: 3, soforId: 7, aciklama: null,
        kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }, { cekiSatiriId: 2, miktar: 4 }], kayitIdler: [7],
      });
      expect(saglayici).toHaveBeenCalledOnceWith('yeni', {
        kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }, { cekiSatiriId: 2, miktar: 4 }], kayitIdler: [7], kayitlar: [],
      });
    });

    it('irsaliyesiz kaydın bir kısmı `kayitlar` ile, tamamı `kayitIdler` ile gider; 409 sunucu mesajıyla gösterilir', () => {
      kur('yeni', kismiSepet());
      api.irsaliyeOlustur.and.returnValue(of({
        isSuccess: false, statusCode: 409, error: 'Seçilen kalemlerden bazıları irsaliyeye giremiyor. · Takip: abc',
        issues: [{ kayitId: 7, mesaj: 'Ürün için 3K tarafında işlem yapılmış; sevk kaydının bir kısmı geri alınamaz. Kaydın tamamını seçin.' }],
      } as ApiResult<GridSeferDetayi>));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(api.irsaliyeOlustur).toHaveBeenCalledOnceWith({
        islemAnahtari: 'anahtar-1', aracId: 3, soforId: 7, aciklama: null,
        kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }], kayitIdler: [12], kayitlar: [{ kayitId: 7, miktar: 1.5 }],
      });
      expect(saglayici.calls.mostRecent().args[1]).withContext('parmak izine kısmi kayıtlar da girer').toEqual({
        kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }], kayitIdler: [12], kayitlar: [{ kayitId: 7, miktar: 1.5 }],
      });
      expect(fixture.componentInstance.hata()).toContain('Takip: abc');
      expect(kok().querySelector('[data-engel="k7"]')?.textContent).toContain('Kaydın tamamını seçin.');
    });

    it('araç ve açıklama değişse de aynı iş aynı anahtarla gider (parmak izine yalnız kalemler ve kayıtlar girer)', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Aynı anahtar farklı gövde.' }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      const kutu = kok().querySelector<HTMLTextAreaElement>('[data-alan="aciklama"]')!;
      kutu.value = 'Sabah seferi';
      kutu.dispatchEvent(new Event('input'));
      tikla('[data-gonder]');
      const [ilk, ikinci] = api.irsaliyeOlustur.calls.allArgs().map(([g]) => g);
      expect([ikinci.aciklama, ikinci.islemAnahtari]).toEqual(['Sabah seferi', ilk.islemAnahtari]);
      expect(cakisma).withContext('aynı anahtar + farklı gövde: sunucu 409, üst ekran yenilenir').toBe(2);
    });

    it('yanıt alınamazsa (ağ hatası / 5xx) belirgin "sonuç bilinmiyor" uyarısı çıkar ve üst ekrana bildirilir', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: false, statusCode: 0, error: 'Sunucuya bağlanılamıyor.' }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(kok().querySelector('[data-sonuc-bilinmiyor]')?.textContent).toContain('GRID_SAHA.IRS_SONUC_BILINMIYOR');
      expect(kok().querySelector('[data-pencere-hatasi]')).toBeNull();
      expect([bilinmeyen, cakisma, tamamlanan.length]).toEqual([1, 0, 0]);
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: false, statusCode: 502, error: 'Bad Gateway' }));
      tikla('[data-gonder]');
      expect(bilinmeyen).toBe(2);
      expect(api.irsaliyeOlustur.calls.allArgs().map(([g]) => g.islemAnahtari)).toEqual(['anahtar-1', 'anahtar-1']);
    });

    it('üst ekran listeyi tazeleyene kadar (kilitli) gönder kapalıdır ve istek gitmez', () => {
      kur('yeni', sepet(), true);
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      expect(kok().querySelector<HTMLButtonElement>('[data-gonder]')!.disabled).toBeTrue();
      void fixture.componentInstance.gonder();
      expect(api.irsaliyeOlustur).not.toHaveBeenCalled();
      fixture.componentRef.setInput('kilitli', false);
      fixture.detectChanges();
      expect(kok().querySelector<HTMLButtonElement>('[data-gonder]')!.disabled).toBeFalse();
    });

    it('403 (yetki ya da olmayan/silinmiş satır) sunucu mesajını gösterir ve üst ekrana bildirilir; 409 akışı çalışmaz', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: false, statusCode: 403, error: 'Bu işlem için yetkiniz yok.' }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(kok().querySelector('[data-pencere-hatasi] strong')?.textContent?.trim()).toBe('Bu işlem için yetkiniz yok.');
      expect([yasak, cakisma, engellenen.length]).toEqual([1, 0, 0]);
    });

    it('"oluşturulduktan sonra geri alınamaz" notu gösterilir; ayrı onay penceresi sorulmaz', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: DETAY }));
      expect(kok().querySelector('[data-geri-alinamaz]')?.textContent).toContain('GRID_SAHA.IRS_GERI_ALINAMAZ');
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(confirm.ask).not.toHaveBeenCalled();
    });

    it('409 engelleri satır/kayıt bazında listelenir ve üst ekrana bildirilir; başarı görünümü yok', () => {
      kur('yeni');
      const yanit = {
        isSuccess: false, statusCode: 409, error: 'Bazı satırlar irsaliyeye eklenemedi.',
        issues: [{ cekiSatiriId: 2, mesaj: "Önceki sevk 3K'da işlemde" }, { kayitId: 7, mesaj: 'Kayıt geri alındı' }],
      };
      api.irsaliyeOlustur.and.returnValue(of(yanit as ApiResult<GridSeferDetayi>));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(kok().querySelector('[data-pencere-hatasi] strong')?.textContent?.trim()).toBe('Bazı satırlar irsaliyeye eklenemedi.');
      expect(metinler('[data-engel-listesi] li b')).toEqual([
        'PA-11 · GRID_SAHA.COL_CRATE 4 · B-2 · Ürün 2',
        'PA-10 · GRID_SAHA.COL_CRATE 4 · B-1 · Ürün 1',
      ]);
      expect(metinler('[data-engel-listesi] li span')).toEqual(["Önceki sevk 3K'da işlemde", 'Kayıt geri alındı']);
      expect(engellenen).toEqual([[
        { cekiSatiriId: 2, kayitId: null, mesaj: "Önceki sevk 3K'da işlemde" },
        { cekiSatiriId: null, kayitId: 7, mesaj: 'Kayıt geri alındı' },
      ]]);
      expect([tamamlanan.length, cakisma]).toEqual([0, 0]);
      expect(kok().querySelector('[data-irsaliye-basari]')).toBeNull();
    });

    it('engelsiz 409 üst ekranı yeniler', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Aynı anahtar farklı gövde.' }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(cakisma).toBe(1);
    });

    it('202 (onaya alındı): bilgi verilir, pencere kapanır; başarı, yenileme ve indirme yok', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } as unknown as GridSeferDetayi }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(toast.info).toHaveBeenCalledOnceWith('GRID_SAHA.IRS_ONAYA_ALINDI');
      expect([tamamlanan.length, kapandi]).toEqual([0, 1]);
      expect(toast.success).not.toHaveBeenCalled();
      expect(api.irsaliyeExcel).not.toHaveBeenCalled();
    });

    it('başarıda irsaliye no, Excel (tüm kalemler), sefer detayı; PDF yalnız irsaliye izniyle', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: DETAY }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(tamamlanan.map((d) => d.id)).toEqual([45]);
      expect(kok().querySelector('[data-sonuc-irsaliye-no]')?.textContent?.trim()).toBe('IRS-2026-000045');
      expect(kok().querySelector('[data-irsaliye-pdf]')).withContext('grid-sefer-irsaliye R yok').toBeNull();
      expect(kok().querySelector('[data-ek-excel]')).toBeNull();
      expect(kok().querySelector('[data-sefer-detayi]')?.getAttribute('href')).toBe('/grid-seferleri/45');
      fixture.detectChanges();
      expect(document.activeElement).withContext('başarı görünümünde odak Kapat\'ta').toBe(kok().querySelector('[data-kapat]'));
      tikla('[data-tum-excel]');
      expect(api.irsaliyeExcel).toHaveBeenCalledOnceWith(45, null);
      expect(indirilen).toEqual(['Irsaliye_Kalemleri_IRS-2026-000045.xlsx']);
    });

    it('başarıda yetkisiz tipte kalem varsa "tüm kalemler" Excel\'i kapalıdır', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: { ...DETAY, gizliKalemSayisi: 2 } }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      const dugme = kok().querySelector<HTMLButtonElement>('[data-tum-excel]')!;
      expect([dugme.disabled, dugme.title]).toEqual([true, 'GRID_SEFER.EXCEL_TUMU_GIZLI']);
    });

    it('irsaliye izni varsa PDF iner (sunucunun dosya adıyla)', () => {
      erisim.add(YETKI.GRID_NAKLIYE.GRID_SEFER_IRSALIYE);
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: DETAY }));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      tikla('[data-irsaliye-pdf]');
      expect(api.irsaliye).toHaveBeenCalledOnceWith(45);
      expect(indirilen).toEqual(['Irsaliye_IRS.pdf']);
    });
  });

  describe('mevcut irsaliyeye ek', () => {
    it('çıkışı son 30 gün içindeki seferler listelenir; seçilmeden gönderilmez', () => {
      kur('ek');
      expect(api.eklenebilirSeferler).toHaveBeenCalledTimes(1);
      expect(kok().querySelectorAll('[data-eklenebilir-sefer]').length).toBe(2);
      tikla('[data-gonder]');
      expect(confirm.ask).not.toHaveBeenCalled();
      expect(metinler('.ip-alan-hatasi')).toEqual(['GRID_SAHA.IRS_HATA_SEFER_ZORUNLU']);
    });

    it('"geri alınamaz, Rev. N+1" onayı sorulur; vazgeçilirse istek gitmez', fakeAsync(() => {
      kur('ek');
      kok().querySelector<HTMLInputElement>('[data-eklenebilir-sefer] input')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(kok().querySelector('[data-ek-uyarisi]')?.textContent).toContain('Rev. 2');
      confirm.ask.and.resolveTo(false);
      tikla('[data-gonder]');
      flushMicrotasks();
      const secenek = confirm.ask.calls.mostRecent().args[0] as ConfirmOptions;
      expect(secenek.title).toBe('GRID_SAHA.IRS_EK_ONAY_BASLIK');
      expect(secenek.type).toBe('warning');
      expect(api.irsaliyeyeEkle).not.toHaveBeenCalled();
    }));

    it('onaylanınca seferin sürümüyle ve tekrar anahtarıyla gönderilir; onay metnindeki irsaliye no düz metindir', fakeAsync(() => {
      kur('ek');
      api.irsaliyeyeEkle.and.returnValue(of({ isSuccess: true, value: { ...DETAY, id: 40, irsaliyeNo: 'IRS-2026-000040', irsaliyeRevizyonNo: 2, ekRevizyonlari: [1, 2] } }));
      kok().querySelector<HTMLInputElement>('[data-eklenebilir-sefer] input')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      tikla('[data-gonder]');
      flushMicrotasks();
      fixture.detectChanges();
      const mesaj = (confirm.ask.calls.mostRecent().args[0] as ConfirmOptions).message;
      expect(mesaj).toBe('2 kalem <strong>IRS-2026-&lt;b&gt;40&lt;/b&gt;</strong> Rev. 2');
      const [id, govde] = api.irsaliyeyeEkle.calls.mostRecent().args;
      expect(id).toBe(40);
      expect(govde).withContext('kısmi seçim yoksa `kayitlar` gönderilmez (eski gövde)').toEqual({
        islemAnahtari: 'anahtar-1', kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }, { cekiSatiriId: 2, miktar: 4 }], kayitIdler: [7], version: 9,
      });
      expect(tamamlanan.length).toBe(1);
      tikla('[data-ek-excel]');
      expect(api.irsaliyeExcel.calls.mostRecent().args).toEqual([40, 2]);
      expect(indirilen).toEqual(['Irsaliye_Kalemleri_IRS-2026-000040_Rev2.xlsx']);
      tikla('[data-tum-excel]');
      expect(api.irsaliyeExcel.calls.mostRecent().args).toEqual([40, null]);
    }));

    it('ek de aynı gövdeyi kullanır: kısmi kayıt `kayitlar` ile, tamamı `kayitIdler` ile', fakeAsync(() => {
      kur('ek', kismiSepet());
      api.irsaliyeyeEkle.and.returnValue(of({ isSuccess: true, value: { ...DETAY, id: 40, irsaliyeRevizyonNo: 2, ekRevizyonlari: [2] } }));
      kok().querySelector<HTMLInputElement>('[data-eklenebilir-sefer] input')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      tikla('[data-gonder]');
      flushMicrotasks();
      expect(api.irsaliyeyeEkle).toHaveBeenCalledOnceWith(40, {
        islemAnahtari: 'anahtar-1', kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }], kayitIdler: [12],
        kayitlar: [{ kayitId: 7, miktar: 1.5 }], version: 9,
      });
    }));

    it('arama seçili seferi gizlerse seçim temizlenir', () => {
      kur('ek');
      kok().querySelector<HTMLInputElement>('[data-eklenebilir-sefer] input')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      const kutu = kok().querySelector<HTMLInputElement>('[data-sefer-ara]')!;
      kutu.value = '000041';
      kutu.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.componentInstance.seciliSeferId()).toBeNull();
    });

    it('ek hatasında sunucu mesajı yoksa ek için ayrı metin gösterilir', fakeAsync(() => {
      kur('ek');
      api.irsaliyeyeEkle.and.returnValue(of({ isSuccess: false, statusCode: 400 }));
      kok().querySelector<HTMLInputElement>('[data-eklenebilir-sefer] input')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      tikla('[data-gonder]');
      flushMicrotasks();
      fixture.detectChanges();
      expect(kok().querySelector('[data-pencere-hatasi] strong')?.textContent?.trim()).toBe('GRID_SAHA.IRS_EK_HATA');
      expect(saglayici.calls.mostRecent().args[0]).toBe('ek');
    }));

    it('engelsiz 409 (sürüm değişti) seçenekleri tazeler ve üst ekranı yeniler', fakeAsync(() => {
      kur('ek');
      api.irsaliyeyeEkle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Sefer siz işlem yaparken değişti.' }));
      kok().querySelector<HTMLInputElement>('[data-eklenebilir-sefer] input')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      tikla('[data-gonder]');
      flushMicrotasks();
      expect([cakisma, api.eklenebilirSeferler.calls.count()]).toEqual([1, 2]);
    }));
  });

  describe('İrsaliyedeki ürünler (parçalı sevk)', () => {
    /** Üst ekran gibi davranır: pencerenin adet olaylarını sepete yazar ve sepeti pencereye geri verir. */
    function sepeteBagla(baslangic: IrsaliyeSepeti): () => IrsaliyeSepeti {
      let guncel = baslangic;
      const c = fixture.componentInstance;
      c.miktarDegisti.subscribe((o) => {
        guncel = sepetMiktariYaz(guncel, o.cekiSatiriId, o.metin);
        fixture.componentRef.setInput('sepet', guncel);
      });
      c.kayitMiktarDegisti.subscribe((o) => {
        guncel = sepetKayitMiktariYaz(guncel, o.kayitId, o.metin);
        fixture.componentRef.setInput('sepet', guncel);
      });
      return () => guncel;
    }
    const kutu = (secici: string) => kok().querySelector<HTMLInputElement>(secici)!;
    const yaz = (girdi: HTMLInputElement, metin: string) => {
      girdi.value = metin;
      girdi.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const kalemKutusu = (id: number) => kutu(`[data-pencere-kalemi][data-ceki-satiri="${id}"] [data-pencere-miktar]`);

    it('her kalem ve kayıt bir satırdır: kimlik, girebilir/kaydın tamamı, düzenlenebilir adet ve gönderilecek toplam', () => {
      kur('yeni', kismiSepet());
      const bolum = kok().querySelector<HTMLElement>('[data-irsaliye-urunleri]')!;
      expect(bolum.querySelector('h6')?.textContent).toContain('GRID_SAHA.IRS_URUNLER');
      expect(bolum.querySelector('h6')?.textContent).toContain('(2)');
      const kalem = bolum.querySelector<HTMLElement>('[data-pencere-kalemi][data-ceki-satiri="1"]')!;
      expect(kalem.textContent).toContain('PA-10');
      expect(kalem.textContent).toContain('GRID_SAHA.COL_CRATE 4');
      expect(kalem.textContent).toContain('B-1');
      expect(kalem.textContent).toContain('Ürün 1');
      expect(kalem.querySelector('[data-pencere-miktar-alani]')?.textContent).toContain('10 Adet');
      expect(kalemKutusu(1).value).toBe('2,5');
      expect(kalem.querySelector('[data-pencere-miktar-alani] em')?.textContent).toBe('Adet');
      expect(kalem.querySelector('[data-pencere-kalan]')?.textContent?.trim()).withContext('azı yazıldı').toBe('GRID_SAHA.IRS_KALAN_BEKLER');
      // Ürün satırıyla gelen irsaliyesiz kayıt 7 satırın altında kendi kutusuyla.
      const altKutu = kalem.querySelector<HTMLElement>('[data-pencere-kayit-kutusu][data-kayit-kutusu="7"]')!;
      expect(altKutu.querySelector<HTMLInputElement>('[data-pencere-kayit-miktar]')!.value).toBe('1,5');
      expect(altKutu.querySelector('[data-pencere-kayit-kalan]')?.textContent?.trim()).toBe('GRID_SAHA.IRS_KAYIT_GERI_ALINIR');
      const kayit = bolum.querySelector<HTMLElement>('[data-pencere-kaydi][data-kayit="12"]')!;
      expect(kayit.textContent).toContain('K-12');
      expect(kayit.textContent).toContain('GRID_SAHA.IRS_KAYIT_MIKTARI: 2 Set');
      expect(kayit.querySelector<HTMLInputElement>('[data-pencere-kayit-miktar]')!.value).withContext('varsayılan tamamı').toBe('2');
      expect(bolum.querySelector('[data-gonderilecek-toplam] strong')?.textContent?.trim()).toBe('4 Adet · 2 Set');
      // Girdinin açıklaması ürün kimliği ve girebilir bilgisidir.
      const aciklama = kalemKutusu(1).getAttribute('aria-describedby')!.split(' ');
      expect(aciklama).toEqual(['ip-urun-s1', 'ip-miktar-bilgi-s1']);
      aciklama.forEach((id) => expect(kok().querySelector(`#${id}`)).not.toBeNull());
    });

    it('kalemin adedi değişince sepete yazılır ve istek gövdesinde o miktar gider', () => {
      kur('yeni');
      const sepetiOku = sepeteBagla(sepet());
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: DETAY }));
      yaz(kalemKutusu(2), '3');
      expect(sepetiOku().kalemler.find((k) => k.cekiSatiriId === 2)?.miktarMetni).withContext('tek kaynak: sepet').toBe('3');
      expect(kalemKutusu(2).value).toBe('3');
      expect(kok().querySelector('[data-pencere-kalemi][data-ceki-satiri="2"] [data-pencere-kalan]')?.textContent?.trim())
        .toBe('GRID_SAHA.IRS_KALAN_BEKLER');
      expect(kok().querySelector('[data-gonderilecek-toplam] strong')?.textContent?.trim()).toBe('5,5 Adet · 3 Set');
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(api.irsaliyeOlustur).toHaveBeenCalledOnceWith({
        islemAnahtari: 'anahtar-1', aracId: 3, soforId: 7, aciklama: null,
        kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }, { cekiSatiriId: 2, miktar: 3 }], kayitIdler: [7],
      });
    });

    it('kaydın miktarı değişince bir kısmı `kayitlar` ile gider', () => {
      kur('yeni', kismiSepet());
      sepeteBagla(kismiSepet());
      api.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: DETAY }));
      yaz(kutu('[data-pencere-kaydi][data-kayit="12"] [data-pencere-kayit-miktar]'), '0,5');
      expect(kok().querySelector('[data-pencere-kaydi] [data-pencere-kayit-kalan]')?.textContent?.trim())
        .toBe('GRID_SAHA.IRS_KAYIT_GERI_ALINIR');
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      expect(api.irsaliyeOlustur.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
        kalemler: [{ cekiSatiriId: 1, miktar: 2.5 }], kayitIdler: [],
        kayitlar: [{ kayitId: 7, miktar: 1.5 }, { kayitId: 12, miktar: 0.5 }],
      }));
    });

    it('sepette (çekmecede) değişen adet pencerede de görünür', () => {
      kur('yeni');
      fixture.componentRef.setInput('sepet', sepetMiktariYaz(sepet(), 1, '1'));
      fixture.detectChanges();
      expect(kalemKutusu(1).value).toBe('1');
      expect(kok().querySelector('[data-gonderilecek-toplam] strong')?.textContent?.trim()).toBe('4 Adet · 4 Set');
    });

    it('aşan, sıfır ya da geçersiz adette satırda hata (aria-describedby ile bağlı) çıkar ve gönder kapanır', () => {
      kur('yeni');
      sepeteBagla(sepet());
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      const satirHatasi = () => kok().querySelector<HTMLElement>('[data-pencere-kalemi][data-ceki-satiri="2"] [data-pencere-satir-hatasi]');
      for (const [metin, anahtar] of [
        ['5', 'GRID_SAHA.IRS_MIKTAR_FAZLA'], ['0', 'GRID_SAHA.IRS_MIKTAR_SIFIR'], ['-1', 'GRID_SAHA.IRS_MIKTAR_GECERSIZ'],
        ['1,23456', 'GRID_SAHA.IRS_MIKTAR_GECERSIZ'], ['', 'GRID_SAHA.IRS_MIKTAR_ZORUNLU'],
      ]) {
        yaz(kalemKutusu(2), metin);
        expect(satirHatasi()?.textContent?.trim()).withContext(metin).toBe(anahtar);
        expect(satirHatasi()!.getAttribute('role')).withContext('role="alert" yok').toBeNull();
        expect(kalemKutusu(2).getAttribute('aria-invalid')).toBe('true');
        expect(kalemKutusu(2).getAttribute('aria-describedby')!.split(' ')).toContain(satirHatasi()!.id);
        expect(kok().querySelector<HTMLButtonElement>('[data-gonder]')!.disabled).withContext(metin).toBeTrue();
      }
      expect(kok().querySelector('[data-pencere-kalemi][data-ceki-satiri="2"]')!.classList).toContain('ip-urun--hata');
      void fixture.componentInstance.gonder();
      expect(api.irsaliyeOlustur).not.toHaveBeenCalled();
      yaz(kalemKutusu(2), '4');
      expect(satirHatasi()).toBeNull();
      expect(kalemKutusu(2).getAttribute('aria-invalid')).toBeNull();
      expect(kok().querySelector<HTMLButtonElement>('[data-gonder]')!.disabled).toBeFalse();
    });

    it('kaydın tamamını aşan miktar kayda özgü hata verir', () => {
      kur('yeni', kismiSepet());
      sepeteBagla(kismiSepet());
      const girdi = kutu('[data-pencere-kaydi][data-kayit="12"] [data-pencere-kayit-miktar]');
      yaz(girdi, '3');
      const hata = kok().querySelector<HTMLElement>('[data-pencere-kaydi] [data-pencere-satir-hatasi]')!;
      expect(hata.textContent?.trim()).toBe('GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA');
      expect(kutu('[data-pencere-kaydi] [data-pencere-kayit-miktar]').getAttribute('aria-describedby')!.split(' ')).toContain(hata.id);
      expect(kok().querySelector<HTMLButtonElement>('[data-gonder]')!.disabled).toBeTrue();
    });

    it('son gönderimin engeli ilgili satırda işaretlenir; üstteki engel listesi kalır', () => {
      kur('yeni');
      api.irsaliyeOlustur.and.returnValue(of({
        isSuccess: false, statusCode: 409, error: 'Bazı satırlar irsaliyeye eklenemedi.',
        issues: [{ cekiSatiriId: 2, mesaj: 'Tadilatta' }],
      } as ApiResult<GridSeferDetayi>));
      tikla('[data-arac-secenek]');
      tikla('[data-sofor-secenek]');
      tikla('[data-gonder]');
      // Üst ekran engel haritasını çekmeceyle aynı kaynaktan verir.
      fixture.componentRef.setInput('satirEngelleri', new Map([['s2', 'Tadilatta']]));
      fixture.detectChanges();
      expect(metinler('[data-engel-listesi] li span')).toEqual(['Tadilatta']);
      const satir2 = kok().querySelector('[data-pencere-kalemi][data-ceki-satiri="2"]')!;
      expect(satir2.classList).toContain('ip-urun--hata');
      expect(satir2.querySelector('[data-pencere-satir-engeli]')?.textContent).toContain('Tadilatta');
      expect(kok().querySelector('[data-pencere-kalemi][data-ceki-satiri="1"] [data-pencere-satir-engeli]')).toBeNull();
    });

    it('üst ekran listeyi tazelerken (kilitli) adetler salt okunurdur ve olay gitmez', () => {
      kur('yeni', sepet(), true);
      const olaylar: string[] = [];
      fixture.componentInstance.miktarDegisti.subscribe((o) => olaylar.push(o.metin));
      expect(kalemKutusu(1).readOnly).toBeTrue();
      fixture.componentInstance.miktarYaz(1, '1');
      expect(olaylar).toEqual([]);
      fixture.componentRef.setInput('kilitli', false);
      fixture.detectChanges();
      expect(kalemKutusu(1).readOnly).toBeFalse();
    });

    it('mevcut irsaliyeye ek kipinde de bölüm vardır ve değişen adet gider', fakeAsync(() => {
      kur('ek');
      sepeteBagla(sepet());
      api.irsaliyeyeEkle.and.returnValue(of({ isSuccess: true, value: { ...DETAY, id: 40, irsaliyeRevizyonNo: 2, ekRevizyonlari: [2] } }));
      expect(kok().querySelectorAll('[data-irsaliye-urunleri] [data-pencere-kalemi]').length).toBe(2);
      yaz(kalemKutusu(1), '1,25');
      kok().querySelector<HTMLInputElement>('[data-eklenebilir-sefer] input')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      tikla('[data-gonder]');
      flushMicrotasks();
      expect(api.irsaliyeyeEkle).toHaveBeenCalledOnceWith(40, {
        islemAnahtari: 'anahtar-1', kalemler: [{ cekiSatiriId: 1, miktar: 1.25 }, { cekiSatiriId: 2, miktar: 4 }], kayitIdler: [7], version: 9,
      });
      fixture.detectChanges();
      expect(kok().querySelector('[data-irsaliye-urunleri]')).withContext('başarı görünümünde bölüm yok').toBeNull();
    }));
  });
});
