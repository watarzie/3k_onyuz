import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AracService } from '../../../core/services/arac.service';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { SoforService } from '../../../core/services/sofor.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, GridSeferDetayi, GridSeferDurum, GridSeferSecenekleri } from '../../../shared/models/index';
import { GridSeferDuzenleComponent } from './grid-sefer-duzenle.component';

const SECENEKLER: GridSeferSecenekleri = {
  araclar: [{ id: 3, plakaGosterim: '34 ABC 123' }, { id: 4, plakaGosterim: '06 XYZ 987' }],
  soforler: [{ id: 7, adSoyad: 'Ayşe Örnek' }, { id: 8, adSoyad: 'Mehmet Deneme' }],
};

const DETAY: GridSeferDetayi = {
  id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yukleniyor, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
  soforAdSoyad: 'Ayşe Örnek', aciklama: 'Sabah', olusturmaTarihi: '2026-11-27T08:00:00', cikisTarihi: null, projeSayisi: 0,
  kalemSayisi: 0, toplamMiktar: 0, teslimAlinanMiktar: 0, yoldaKalemSayisi: 0, version: 11, iptalGerekcesi: null,
  olusturan: null, cikaran: null, gizliKalemSayisi: 0, kayitlar: [], irsaliyeNo: null, irsaliyeTarihi: null,
  irsaliyeRevizyonNo: 0,
};

describe('GridSeferDuzenleComponent', () => {
  let api: jasmine.SpyObj<GridSeferService>;
  let aracApi: jasmine.SpyObj<AracService>;
  let soforApi: jasmine.SpyObj<SoforService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<GridSeferDuzenleComponent>;
  let kaydedilenler: GridSeferDetayi[];
  let cakismaSayisi: number;

  function kur(kayit: GridSeferDetayi | null, secenekYaniti: ApiResult<GridSeferSecenekleri> = { isSuccess: true, value: SECENEKLER }) {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['secenekler', 'olustur', 'guncelle']);
    aracApi = jasmine.createSpyObj<AracService>('AracService', ['liste']);
    soforApi = jasmine.createSpyObj<SoforService>('SoforService', ['liste']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.secenekler.and.returnValue(of(secenekYaniti));
    api.olustur.and.returnValue(of({ isSuccess: true, value: DETAY }));
    api.guncelle.and.returnValue(of({ isSuccess: true, value: { ...DETAY, version: 12 } }));
    TestBed.configureTestingModule({
      imports: [GridSeferDuzenleComponent],
      providers: [
        { provide: GridSeferService, useValue: api },
        // Faz 1 tanım uçları bu pencerede artık çağrılmamalı.
        { provide: AracService, useValue: aracApi },
        { provide: SoforService, useValue: soforApi },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    fixture = TestBed.createComponent(GridSeferDuzenleComponent);
    fixture.componentRef.setInput('kayit', kayit);
    fixture.componentRef.setInput('guncelSurum', kayit?.version ?? null);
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

  it('seçenekler tek istekte secenekler ucundan gelir; Faz 1 araç/şoför listeleri çağrılmaz', () => {
    kur(null);
    expect(api.secenekler).toHaveBeenCalledTimes(1);
    expect(aracApi.liste).not.toHaveBeenCalled();
    expect(soforApi.liste).not.toHaveBeenCalled();
    expect(metinler('[data-arac-secenek]')).toEqual(['34 ABC 123', '06 XYZ 987']);
    expect(metinler('[data-sofor-secenek]')).toEqual(['Ayşe Örnek', 'Mehmet Deneme']);
  });

  it('seçenekler düz düğme listesidir (listbox/option rolleri yok)', () => {
    kur(null);
    expect(kok().querySelector('[role="listbox"], [role="option"]')).toBeNull();
    expect(kok().querySelector('[data-arac-secenek]')!.tagName).toBe('BUTTON');
  });

  it('arama kutusu gelen listeyi yerelde süzer (büyük/küçük harf ve boşluk fark etmez); yeni istek atılmaz', () => {
    kur(null);
    yaz('[data-arac-ara]', '06xyz');
    expect(metinler('[data-arac-secenek]')).toEqual(['06 XYZ 987']);
    yaz('[data-sofor-ara]', 'ÖRNEK');
    expect(metinler('[data-sofor-secenek]')).toEqual(['Ayşe Örnek']);
    yaz('[data-sofor-ara]', 'yok');
    expect(kok().querySelector('[data-alan="sofor"] .gsd-bos')?.textContent).toContain('GRID_SEFER.SOFOR_YOK');
    expect(api.secenekler).toHaveBeenCalledTimes(1);
  });

  it('araç ve şoför seçilmeden kaydedilemez; alan hataları gösterilir', () => {
    kur(null);
    tikla('[data-kaydet]');
    expect(api.olustur).not.toHaveBeenCalled();
    expect(metinler('.tp-alan-hatasi')).toEqual(['GRID_SEFER.HATA_ARAC_ZORUNLU', 'GRID_SEFER.HATA_SOFOR_ZORUNLU']);
  });

  it('seçilen araç ve şoförle POST edilir; açıklama boşsa null gider', () => {
    kur(null);
    tikla('[data-arac-secenek]');
    tikla('[data-sofor-secenek]');
    expect(kok().querySelector('[data-secili-arac]')?.textContent).toContain('34 ABC 123');
    tikla('[data-kaydet]');
    expect(api.olustur).toHaveBeenCalledOnceWith({ aracId: 3, soforId: 7, aciklama: null });
    expect(toast.success).toHaveBeenCalledOnceWith('GRID_SEFER.ACILDI');
    expect(kaydedilenler.map((d) => d.id)).toEqual([45]);
  });

  it('düzenlemede seferdeki araç ve şoför seçili açılır; "Değiştir" listeyi açar', () => {
    kur(DETAY);
    expect(kok().querySelector('[data-secili-sofor]')?.textContent).toContain('Ayşe Örnek');
    expect(kok().querySelector<HTMLTextAreaElement>('[data-alan="aciklama"]')!.value).toBe('Sabah');
    tikla('[data-arac-degistir]');
    expect(metinler('[data-arac-secenek]')).toEqual(['34 ABC 123', '06 XYZ 987']);
  });

  it('düzenleme PUT ile sürümle gönderilir', () => {
    kur(DETAY);
    tikla('[data-kaydet]');
    expect(api.guncelle).toHaveBeenCalledOnceWith(45, { aracId: 3, soforId: 7, aciklama: 'Sabah', version: 11 });
    expect(toast.success).toHaveBeenCalledOnceWith('GRID_SEFER.GUNCELLENDI');
  });

  it('seçenekler alınamazsa sunucu mesajı gösterilir; düzenlemede mevcut seçimle kaydedilebilir', () => {
    kur(DETAY, { isSuccess: false, statusCode: 403, error: 'Bu işlem için yetkiniz yok.' });
    expect(kok().querySelector('[data-secenek-hatasi]')?.textContent?.trim()).toBe('Bu işlem için yetkiniz yok.');
    tikla('[data-kaydet]');
    expect(api.guncelle).toHaveBeenCalledTimes(1);
  });

  it('409: sunucu mesajı gösterilir, üst ekran uyarılır; sürüm değiştiyse yeniden açma notu çıkar ve Kaydet kapanır', () => {
    kur(DETAY);
    api.guncelle.and.returnValue(of({ isSuccess: false, statusCode: 409, error: 'Sefer yola çıkmış; düzenlenemez.' }));
    tikla('[data-kaydet]');
    expect(kok().querySelector('[data-pencere-hatasi]')?.textContent?.trim()).toBe('Sefer yola çıkmış; düzenlenemez.');
    expect(cakismaSayisi).toBe(1);
    expect(kok().querySelector('[data-yeniden-ac-notu]')).withContext('sürüm henüz aynı').toBeNull();

    fixture.componentRef.setInput('guncelSurum', 12);
    fixture.detectChanges();
    expect(kok().querySelector('[data-yeniden-ac-notu]')).not.toBeNull();
    expect(kok().querySelector<HTMLButtonElement>('[data-kaydet]')!.disabled).toBeTrue();
    expect(kaydedilenler).toEqual([]);
  });

  it('400 doğrulama hatasında madde metinleri listelenir', () => {
    kur(DETAY);
    // Sunucunun `issues` alanı BaseApiService'in hata nesnesine olduğu gibi taşınır.
    const yanit = { isSuccess: false, statusCode: 400, error: 'Doğrulama hatası', issues: ['Şoför aktif değil.'] };
    api.guncelle.and.returnValue(of(yanit as ApiResult<GridSeferDetayi>));
    tikla('[data-kaydet]');
    expect(metinler('.tp-hata li')).toEqual(['Şoför aktif değil.']);
  });
});
