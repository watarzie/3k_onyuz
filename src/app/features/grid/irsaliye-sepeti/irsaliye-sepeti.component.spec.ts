import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProjeTipi } from '../../../core/constants/enums';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSahaUrunDto, GridSevkKaydi, GridSevkKaydiDurum, GridSevkPartiTuru } from '../../../shared/models/index';
import {
  BOS_SEPET,
  IrsaliyeSepeti,
  engelHaritasi,
  sepetKayitMiktariYaz,
  sepetMiktariYaz,
  sepeteKayitEkle,
  sepetIrsaliyesizEkle,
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
    irsaliyeEngeli: null, irsaliyesizYoldaMiktar: 0, aktifSevkSeferleri: [], irsaliyesizKayitIdler: [],
    irsaliyesizKayitlar: [], ...ek,
  };
}

const KAYIT = {
  id: 77, projeId: 11, projeNo: 'PA-11', projeTipiId: ProjeTipi.Saha, cekiSatiriId: 9, barkodNo: 'K-77', urunAciklama: 'Vida',
  sandikNo: '2', birim: 'Set', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 2, teslimAlinanMiktar: 0,
  durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-12-01T10:00:00', sevkEden: 'Grid', irsaliyeSonrasiEklendi: false,
  sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: null,
} as GridSevkKaydi;

const sepetIrsaliyesizEkleKapat = (s: IrsaliyeSepeti) => sepetIrsaliyesizEkle(s, 1, false);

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
    c.kayitMiktarDegisti.subscribe((o) => olaylar.push(`kayitMiktar:${o.kayitId}:${o.metin}`));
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

  it("miktar kutusu girebilir miktarın yanında; azı yazılınca kalan Grid'de bekler ipucu çıkar", () => {
    const tam = sepeteSatirEkle(BOS_SEPET, satir(1), 'tr');
    kur(tam);
    const alan = kok().querySelector<HTMLElement>('[data-sepet-miktar-alani]')!;
    expect(alan.querySelector('label')!.textContent).toContain('GRID_SAHA.IRS_MIKTAR');
    expect(alan.querySelector('[data-sepet-miktar]')).not.toBeNull();
    expect(alan.textContent).toContain('GRID_SAHA.IRS_GIREBILIR');
    expect(alan.textContent).withContext('tamamı yazılıyken ipucu').toContain('GRID_SAHA.IRS_MIKTAR_IPUCU');
    expect(alan.querySelector('[data-sepet-kalan]')).toBeNull();
    const bilgiId = alan.querySelector('[data-sepet-miktar]')!.getAttribute('aria-describedby')!;
    expect(kok().querySelector(`#${bilgiId}`)).not.toBeNull();

    fixture.componentRef.setInput('sepet', sepetMiktariYaz(tam, 1, '1'));
    fixture.detectChanges();
    expect(kok().querySelector('[data-sepet-kalan]')?.textContent?.trim()).toBe('GRID_SAHA.IRS_KALAN_BEKLER');
    expect(fixture.componentInstance.kalemler()[0].kalanMetni).toBe('GRID_SAHA.IRS_KALAN_BEKLER');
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

  it('listeden eklenen kaydın gönderilecek miktarı değiştirilebilir; azı yazılınca geri alınır ipucu çıkar', () => {
    const sepet = sepeteKayitEkle(BOS_SEPET, { ...KAYIT, miktar: 5 });
    kur(sepet);
    const alan = () => kok().querySelector<HTMLElement>('[data-sepet-kaydi] [data-kayit-miktar-alani]')!;
    const kutu = () => alan().querySelector<HTMLInputElement>('[data-kayit-miktar]')!;
    expect(kutu().value).withContext('varsayılan kaydın tamamı').toBe('5');
    expect(alan().textContent).toContain('GRID_SAHA.IRS_KAYIT_MIKTARI');
    expect(alan().textContent).toContain('GRID_SAHA.IRS_KAYIT_IPUCU');
    expect(alan().querySelector('[data-kayit-kalan]')).toBeNull();
    expect(kok().querySelector(`#${kutu().getAttribute('aria-describedby')}`)).not.toBeNull();
    kutu().value = '3';
    kutu().dispatchEvent(new Event('input'));
    expect(olaylar).toEqual(['kayitMiktar:77:3']);

    fixture.componentRef.setInput('sepet', sepetKayitMiktariYaz(sepet, 77, '3'));
    fixture.detectChanges();
    expect(alan().querySelector('[data-kayit-kalan]')?.textContent?.trim()).toBe('GRID_SAHA.IRS_KAYIT_GERI_ALINIR');
    expect(fixture.componentInstance.kayitlar()[0].kutu.kalanMetni).toBe('GRID_SAHA.IRS_KAYIT_GERI_ALINIR');
    expect(dugme('irsaliye-olustur').disabled).toBeFalse();

    fixture.componentRef.setInput('sepet', sepetKayitMiktariYaz(sepet, 77, '6'));
    fixture.detectChanges();
    expect(kutu().getAttribute('aria-invalid')).toBe('true');
    const kayitHatasi = kok().querySelector('[data-sepet-kaydi] [data-sepet-hatasi]')!;
    expect(kayitHatasi.textContent?.trim()).toBe('GRID_SAHA.IRS_KAYIT_MIKTAR_FAZLA');
    // Hata girdinin açıklamasıdır; role="alert" yok (her tuşta yeniden okunmaz).
    expect(kayitHatasi.getAttribute('role')).toBeNull();
    expect(kutu().getAttribute('aria-describedby')!.split(' ')).toContain(kayitHatasi.id);
    expect(dugme('irsaliye-olustur').disabled).toBeTrue();
  });

  it('ürün satırının irsaliyesiz kayıtları gönderilecekken her biri için miktar kutusu çıkar (miktarı bilinenler)', () => {
    const sepet = sepeteSatirEkle(BOS_SEPET, satir(1, {
      irsaliyesizYoldaMiktar: 5, irsaliyesizKayitIdler: [7, 8],
      irsaliyesizKayitlar: [{ kayitId: 7, miktar: 3 }, { kayitId: 8, miktar: 2 }],
    }), 'tr');
    kur(sepet);
    const kutular = () => Array.from(kok().querySelectorAll<HTMLElement>('[data-sepet-kalemi] [data-kayit-miktar-alani]'));
    expect(kutular().map((k) => k.getAttribute('data-kayit-kutusu'))).toEqual(['7', '8']);
    expect(kutular().map((k) => k.querySelector('input')!.value)).toEqual(['3', '2']);
    expect(kutular()[0].textContent).withContext('birden çok kayıtta kayıt etiketi').toContain('GRID_SAHA.IRS_KAYIT_NO');
    kutular()[1].querySelector('input')!.value = '1';
    kutular()[1].querySelector('input')!.dispatchEvent(new Event('input'));
    expect(olaylar).toEqual(['kayitMiktar:8:1']);

    fixture.componentRef.setInput('sepet', sepetIrsaliyesizEkleKapat(sepet));
    fixture.detectChanges();
    expect(kutular().length).withContext('"irsaliyesiz de eklensin" kapalıyken kutu yok').toBe(0);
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
    const hata = kok().querySelector('[data-sepet-hatasi]')!;
    expect(hata.textContent?.trim()).toBe('GRID_SAHA.IRS_MIKTAR_BINLIK');
    expect(hata.getAttribute('role')).withContext('role="alert" yok').toBeNull();
    const aciklama = kok().querySelector('[data-sepet-miktar]')!.getAttribute('aria-describedby')!.split(' ');
    expect(aciklama).toEqual(['sepet-miktar-bilgi-1', hata.id]);
    expect(hata.id).toBe('sepet-hata-s1');
    expect(kok().querySelector('[data-sepet-engeli]')?.textContent).toContain('Tadilatta');
    expect(kok().querySelector('[data-sepet-kalemi]')!.classList).toContain('ics-oge--hata');
    expect([dugme('irsaliye-olustur').disabled, dugme('mevcuta-ekle').disabled]).toEqual([true, true]);
    expect(kok().querySelector('[data-islem-engeli]')?.textContent?.trim()).toBe('GRID_SAHA.IRS_SEPET_HATALI');
  });
});
