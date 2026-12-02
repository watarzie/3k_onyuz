import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, GridSeferDetayi, GridSeferDurum, GridSeferSecenekleri } from '../../../shared/models/index';
import { GridSeferDuzenleComponent } from './grid-sefer-duzenle.component';

const SECENEKLER: GridSeferSecenekleri = {
  araclar: [{ id: 3, plakaGosterim: '34 ABC 123' }, { id: 4, plakaGosterim: '06 XYZ 987' }],
  soforler: [{ id: 7, adSoyad: 'Ayşe Örnek' }, { id: 8, adSoyad: 'Mehmet Deneme' }],
};

/** İrsaliyesi kesilmiş (Yolda) sefer: sefer artık yalnız irsaliyeyle açılır. */
const DETAY: GridSeferDetayi = {
  id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yolda, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
  soforAdSoyad: 'Ayşe Örnek', aciklama: 'Sabah', olusturmaTarihi: '2026-11-27T08:00:00', cikisTarihi: '2026-11-27T08:00:00',
  projeSayisi: 1, kalemSayisi: 1, toplamMiktar: 4, teslimAlinanMiktar: 0, yoldaKalemSayisi: 1, version: 11,
  iptalGerekcesi: null, olusturan: null, cikaran: null, gizliKalemSayisi: 0, kayitlar: [], ekRevizyonlari: [], irsaliyeNo: 'IRS-2026-000045',
  irsaliyeTarihi: '2026-11-27T08:00:00', irsaliyeRevizyonNo: 1,
};

describe('GridSeferDuzenleComponent', () => {
  let api: jasmine.SpyObj<GridSeferService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<GridSeferDuzenleComponent>;
  let kaydedilenler: GridSeferDetayi[];
  let cakismaSayisi: number;

  function kur(kayit: GridSeferDetayi = DETAY, secenekYaniti: ApiResult<GridSeferSecenekleri> = { isSuccess: true, value: SECENEKLER }) {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['secenekler', 'guncelle']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.secenekler.and.returnValue(of(secenekYaniti));
    api.guncelle.and.returnValue(of({ isSuccess: true, value: { ...DETAY, version: 12, irsaliyeRevizyonNo: 2 } }));
    TestBed.configureTestingModule({
      imports: [GridSeferDuzenleComponent],
      providers: [
        { provide: GridSeferService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    fixture = TestBed.createComponent(GridSeferDuzenleComponent);
    fixture.componentRef.setInput('kayit', kayit);
    fixture.componentRef.setInput('guncelSurum', kayit.version);
    kaydedilenler = [];
    cakismaSayisi = 0;
    fixture.componentInstance.kaydedildi.subscribe((d) => kaydedilenler.push(d));
    fixture.componentInstance.cakisma.subscribe(() => cakismaSayisi++);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const tikla = (secici: string) => {
    kok().querySelector<HTMLButtonElement>(secici)!.click();
    fixture.detectChanges();
  };
  const yaz = (secici: string, deger: string) => {
    const kutu = kok().querySelector<HTMLInputElement>(secici)!;
    kutu.value = deger;
    kutu.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const metinler = (secici: string) => Array.from(kok().querySelectorAll(secici)).map((e) => e.textContent?.trim());

  it('yalnız düzenleme penceresidir: başlık düzenle, düğme Kaydet; yeni sefer akışı yok', () => {
    kur();
    expect(kok().querySelector('#sefer-duzenle-baslik')?.textContent).toContain('GRID_SEFER.DUZENLE_BASLIK');
    expect(kok().querySelector('[data-kaydet]')?.textContent).toContain('GRID_SEFER.KAYDET');
    expect(kok().textContent).not.toContain('GRID_SEFER.SEFER_AC');
  });

  it('seferdeki araç ve şoför seçili açılır; "Değiştir" listeyi açar ve arama yerelde süzer', () => {
    kur();
    expect(api.secenekler).toHaveBeenCalledTimes(1);
    expect(kok().querySelector('[data-secili-sofor]')?.textContent).toContain('Ayşe Örnek');
    expect(kok().querySelector<HTMLTextAreaElement>('[data-alan="aciklama"]')!.value).toBe('Sabah');
    tikla('[data-arac-degistir]');
    expect(metinler('[data-arac-secenek]')).toEqual(['34 ABC 123', '06 XYZ 987']);
    yaz('[data-arac-ara]', '06xyz');
    expect(metinler('[data-arac-secenek]')).toEqual(['06 XYZ 987']);
    expect(api.secenekler).toHaveBeenCalledTimes(1);
  });

  it('yola çıkmış seferde uyarı yalnız araç ya da şoför değişince çıkar; açıklama değişikliği revizyon artırmaz', () => {
    kur();
    expect(kok().querySelector('[data-revizyon-uyarisi]')).withContext('değişiklik yok').toBeNull();
    yaz('[data-alan="aciklama"]', 'Öğle seferi');
    expect(kok().querySelector('[data-revizyon-uyarisi]')).withContext('yalnız açıklama').toBeNull();
    tikla('[data-sofor-degistir]');
    kok().querySelectorAll<HTMLButtonElement>('[data-sofor-secenek]')[1].click();
    fixture.detectChanges();
    expect(kok().querySelector('[data-revizyon-uyarisi]')?.textContent).toContain('GRID_SEFER.DUZENLE_REVIZYON_UYARISI');
    tikla('[data-sofor-degistir]');
    kok().querySelectorAll<HTMLButtonElement>('[data-sofor-secenek]')[0].click();
    fixture.detectChanges();
    expect(kok().querySelector('[data-revizyon-uyarisi]')).withContext('aynı şoföre dönüldü').toBeNull();
    tikla('[data-arac-degistir]');
    kok().querySelectorAll<HTMLButtonElement>('[data-arac-secenek]')[1].click();
    fixture.detectChanges();
    expect(kok().querySelector('[data-revizyon-uyarisi]')).withContext('araç değişti').not.toBeNull();
  });

  it('eski Yükleniyor (irsaliyesiz) seferde revizyon uyarısı çıkmaz', () => {
    kur({ ...DETAY, durum: GridSeferDurum.Yukleniyor, irsaliyeNo: null, irsaliyeRevizyonNo: 0 });
    expect(kok().querySelector('[data-revizyon-uyarisi]')).toBeNull();
  });

  it('düzenleme PUT ile sürümle gönderilir; açıklama boşsa null gider', () => {
    kur();
    tikla('[data-sofor-degistir]');
    kok().querySelectorAll<HTMLButtonElement>('[data-sofor-secenek]')[1].click();
    fixture.detectChanges();
    const kutu = kok().querySelector<HTMLTextAreaElement>('[data-alan="aciklama"]')!;
    kutu.value = '   ';
    kutu.dispatchEvent(new Event('input'));
    tikla('[data-kaydet]');
    expect(api.guncelle).toHaveBeenCalledOnceWith(45, { aracId: 3, soforId: 8, aciklama: null, version: 11 });
    expect(toast.success).toHaveBeenCalledOnceWith('GRID_SEFER.GUNCELLENDI');
    expect(kaydedilenler.map((d) => d.irsaliyeRevizyonNo)).toEqual([2]);
  });

  it('şoför seçimi kaldırılınca kaydedilmez; alan hatası gösterilir', () => {
    kur();
    tikla('[data-sofor-degistir]');
    tikla('[data-kaydet]');
    expect(api.guncelle).not.toHaveBeenCalled();
    expect(metinler('.tp-alan-hatasi')).toEqual(['GRID_SEFER.HATA_SOFOR_ZORUNLU']);
  });

  it('seçenekler alınamazsa sunucu mesajı gösterilir; mevcut seçimle kaydedilebilir', () => {
    kur(DETAY, { isSuccess: false, statusCode: 403, error: 'Bu işlem için yetkiniz yok.' });
    expect(kok().querySelector('[data-secenek-hatasi]')?.textContent?.trim()).toBe('Bu işlem için yetkiniz yok.');
    tikla('[data-kaydet]');
    expect(api.guncelle).toHaveBeenCalledTimes(1);
  });

  it('409: sunucu mesajı gösterilir, üst ekran uyarılır; sürüm değiştiyse yeniden açma notu çıkar ve Kaydet kapanır', () => {
    kur();
    api.guncelle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Sefer siz düzenlerken değişti.' }));
    tikla('[data-kaydet]');
    expect(kok().querySelector('[data-pencere-hatasi]')?.textContent?.trim()).toBe('Sefer siz düzenlerken değişti.');
    expect(cakismaSayisi).toBe(1);
    expect(kok().querySelector('[data-yeniden-ac-notu]')).withContext('sürüm henüz aynı').toBeNull();

    fixture.componentRef.setInput('guncelSurum', 12);
    fixture.detectChanges();
    expect(kok().querySelector('[data-yeniden-ac-notu]')).not.toBeNull();
    expect(kok().querySelector<HTMLButtonElement>('[data-kaydet]')!.disabled).toBeTrue();
    expect(kaydedilenler).toEqual([]);
  });

  it('202 (onaya alındı): bilgi verilir ve pencere kapanır; kaydedildi bildirilmez', () => {
    kur();
    let kapandi = 0;
    fixture.componentInstance.kapandi.subscribe(() => kapandi++);
    api.guncelle.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } as unknown as GridSeferDetayi }));
    tikla('[data-kaydet]');
    expect(toast.info).toHaveBeenCalledOnceWith('GRID_SEFER.ONAYA_ALINDI');
    expect(toast.success).not.toHaveBeenCalled();
    expect([kaydedilenler.length, kapandi]).toEqual([0, 1]);
  });

  it('400 doğrulama hatasında madde metinleri listelenir', () => {
    kur();
    // Sunucunun `issues` alanı BaseApiService'in hata nesnesine olduğu gibi taşınır.
    const yanit = { isSuccess: false, statusCode: 400, error: 'Doğrulama hatası', issues: ['Şoför aktif değil.'] };
    api.guncelle.and.returnValue(of(yanit as ApiResult<GridSeferDetayi>));
    tikla('[data-kaydet]');
    expect(metinler('.tp-hata li')).toEqual(['Şoför aktif değil.']);
  });
});
