import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProjeTipi } from '../../../core/constants/enums';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSahaUrunDto, GridSevkKaydi, GridSevkKaydiDurum, GridSevkPartiTuru } from '../../../shared/models/index';
import {
  BOS_SEPET,
  IrsaliyeSepeti,
  engelHaritasi,
  sepetMiktariYaz,
  sepeteKayitEkle,
  sepeteSatirEkle,
  sepetiTazele,
} from '../ortak/irsaliye-sepeti';
import { IrsaliyeSepetiComponent } from './irsaliye-sepeti.component';

function satir(id: number, ek: Partial<GridSahaUrunDto> = {}): GridSahaUrunDto {
  return {
    cekiSatiriId: id, projeId: 10, projeNo: 'PA-10', projeTipiId: ProjeTipi.Normal, musteri: 'M', sandikNo: '4', siraNo: id,
    barkodNo: `B-${id}`, aciklama: `Ürün ${id}`, birim: 'Adet', istenenAdet: 10, gridGelenAdet: 10, trafoSevkAdet: 0,
    ucKGelenMiktar: 0, yoldakiMiktar: 0, griddeBekleyenMiktar: 10, gridDurumuId: 8, gridDurumuMetni: 'Tam Geldi',
    gridSevkDurumuId: 1, gridSevkDurumuMetni: 'Bekliyor', sahayaAktarildiMi: false, irsaliyeyeGirebilirMiktar: 2.5,
    irsaliyeEngeli: null, irsaliyesizYoldaMiktar: 0, aktifSevkSeferleri: [], irsaliyesizKayitIdler: [], ...ek,
  };
}

const KAYIT = {
  id: 77, projeId: 11, projeNo: 'PA-11', projeTipiId: ProjeTipi.Saha, cekiSatiriId: 9, barkodNo: 'K-77', urunAciklama: 'Vida',
  sandikNo: '2', birim: 'Set', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 2, teslimAlinanMiktar: 0,
  durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-12-01T10:00:00', sevkEden: 'Grid', irsaliyeSonrasiEklendi: false,
  sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: null,
} as GridSevkKaydi;

describe('IrsaliyeSepetiComponent (çekmece)', () => {
  let fixture: ComponentFixture<IrsaliyeSepetiComponent>;
  let olaylar: string[];

  function kur(sepet: IrsaliyeSepeti, engeller: ReadonlyMap<string, string> = new Map()): void {
    TestBed.configureTestingModule({
      imports: [IrsaliyeSepetiComponent],
      providers: [{ provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } }],
    });
    fixture = TestBed.createComponent(IrsaliyeSepetiComponent);
    fixture.componentRef.setInput('sepet', sepet);
    fixture.componentRef.setInput('engeller', engeller);
    olaylar = [];
    const c = fixture.componentInstance;
    c.miktarDegisti.subscribe((o) => olaylar.push(`miktar:${o.cekiSatiriId}:${o.metin}`));
    c.irsaliyesizDegisti.subscribe((o) => olaylar.push(`irsaliyesiz:${o.cekiSatiriId}:${o.acik}`));
    c.satirCikar.subscribe((id) => olaylar.push(`satir:${id}`));
    c.kayitCikar.subscribe((id) => olaylar.push(`kayit:${id}`));
    c.temizle.subscribe(() => olaylar.push('temizle'));
    c.yeniIrsaliyesizEkle.subscribe((id) => olaylar.push(`yeni:${id}`));
    c.irsaliyeOlustur.subscribe(() => olaylar.push('olustur'));
    c.mevcutaEkle.subscribe(() => olaylar.push('ekle'));
    fixture.detectChanges();
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const dugme = (ad: string) => kok().querySelector<HTMLButtonElement>(`[data-${ad}]`)!;

  it('boş sepette bilgi gösterilir, işlemler kapalıdır', () => {
    kur(BOS_SEPET);
    expect(kok().textContent).toContain('GRID_SAHA.IRS_SEPET_BOS_BASLIK');
    expect([dugme('irsaliye-olustur').disabled, dugme('mevcuta-ekle').disabled, dugme('sepeti-temizle').disabled])
      .toEqual([true, true, true]);
  });

  it('satır ve kayıt listelenir; miktar, irsaliyesiz seçeneği, çıkarma ve işlemler olay olarak bildirilir', () => {
    let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7] }), 'tr');
    sepet = sepeteKayitEkle(sepet, KAYIT);
    kur(sepet);
    expect(kok().querySelectorAll('[data-sepet-kalemi]').length).toBe(1);
    expect(kok().querySelectorAll('[data-sepet-kaydi]').length).toBe(1);
    const miktar = kok().querySelector<HTMLInputElement>('[data-sepet-miktar]')!;
    expect(miktar.value).toBe('2,5');
    miktar.value = '1,5';
    miktar.dispatchEvent(new Event('input'));
    const secenek = kok().querySelector<HTMLInputElement>('[data-irsaliyesiz-ekle]')!;
    expect(secenek.checked).toBeTrue();
    secenek.checked = false;
    secenek.dispatchEvent(new Event('change'));
    dugme('satiri-cikar').click();
    dugme('kaydi-cikar').click();
    dugme('irsaliye-olustur').click();
    dugme('mevcuta-ekle').click();
    dugme('sepeti-temizle').click();
    expect(olaylar).toEqual(['miktar:1:1,5', 'irsaliyesiz:1:false', 'satir:1', 'kayit:77', 'olustur', 'ekle', 'temizle']);
  });

  it('yeni sevki olmayan satır yalnız irsaliyesizleriyle girer (miktar kutusu yok)', () => {
    kur(sepeteSatirEkle(BOS_SEPET, satir(1, {
      irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: "Önceki sevk 3K'da işlemde", irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7],
    }), 'tr'));
    expect(kok().querySelector('[data-sepet-miktar]')).toBeNull();
    expect(kok().querySelector('[data-yalniz-irsaliyesiz]')).not.toBeNull();
    expect(kok().querySelector('[data-sepet-engeli]')?.textContent).toContain("Önceki sevk 3K'da işlemde");
    expect(dugme('irsaliye-olustur').disabled).toBeFalse();
  });

  it('açılışta odak çekmecededir', () => {
    kur(BOS_SEPET);
    expect(document.activeElement).toBe(kok().querySelector('[data-irsaliye-sepeti]'));
  });

  it('satırda beliren yeni irsaliyesiz kayıt işaretlenir ve "Ekle" olay olarak bildirilir; miktar bilinmiyorsa kayıt sayısı yazar', () => {
    let sepet = sepeteSatirEkle(BOS_SEPET, satir(1, { irsaliyesizYoldaMiktar: 3, irsaliyesizKayitIdler: [7] }), 'tr');
    sepet = sepetiTazele(sepet, [satir(1, { irsaliyesizYoldaMiktar: 5, irsaliyesizKayitIdler: [7, 8] })], 'tr');
    kur(sepet);
    expect(kok().querySelector('[data-yeni-irsaliyesiz]')?.textContent).toContain('(1)');
    expect(kok().querySelector('[data-irsaliyesiz-ekle]')?.closest('label')?.textContent).toContain('GRID_SAHA.IRS_IRSALIYESIZ_KAYIT_DE_EKLE');
    dugme('yeni-irsaliyesiz-ekle').click();
    expect(olaylar).toEqual(['yeni:1']);
  });

  it('hatalı miktar satırda gösterilir ve işlemleri kapatır; son gönderimin engeli satırda işaretlenir', () => {
    let sepet = sepeteSatirEkle(BOS_SEPET, satir(1), 'tr');
    sepet = sepetMiktariYaz(sepet, 1, '1.250');
    kur(sepet, engelHaritasi([{ cekiSatiriId: 1, mesaj: 'Tadilatta' }]));
    expect(kok().querySelector('[data-sepet-hatasi]')?.textContent?.trim()).toBe('GRID_SAHA.IRS_MIKTAR_BINLIK');
    expect(kok().querySelector('[data-sepet-engeli]')?.textContent).toContain('Tadilatta');
    expect(kok().querySelector('[data-sepet-kalemi]')!.classList).toContain('ics-oge--hata');
    expect([dugme('irsaliye-olustur').disabled, dugme('mevcuta-ekle').disabled]).toEqual([true, true]);
    expect(kok().querySelector('[data-islem-engeli]')?.textContent?.trim()).toBe('GRID_SAHA.IRS_SEPET_HATALI');
  });
});
