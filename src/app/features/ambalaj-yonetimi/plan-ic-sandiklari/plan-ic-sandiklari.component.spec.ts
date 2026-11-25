import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PlanIcSandiklariComponent } from './plan-ic-sandiklari.component';
import {
  icSandikEklenebilirMi,
  icSandikSablonEtiketi,
  planIcSandikFormHatasi,
  planIcSandikIstegi,
  ustSandigaGoreIcSandiklar,
} from './plan-ic-sandiklari';
import { AmbalajService } from '../../../core/services/ambalaj.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  AmbalajBagimsizSandikDto,
  AmbalajIcSandikSablonDto,
  AmbalajUretimKalemDto,
} from '../../../shared/models';

const sablon: AmbalajIcSandikSablonDto = {
  id: 7,
  ad: 'Trafo iç sandığı',
  sandikTipi: 'Kontrplak Sandık',
  boy: 900,
  en: 600,
  yukseklik: 500,
  aktif: true,
  kullanimSayisi: 2,
};

const kalem: AmbalajUretimKalemDto = {
  id: 11, kaynakSandikId: 41, tur: 1, turMetni: 'Normal', uretimeAlindi: false, sandikNo: '15',
  ad: 'Ana sandık', sandikTipi: 'Ahşap Kapalı', adet: 1, boy: 2000, en: 1200, yukseklik: 1800,
  hacimM3: 1.25, ambalajaDahilMi: true, ambalajKarariOneriliyor: false,
};

function icSandik(ek: Partial<AmbalajBagimsizSandikDto>): AmbalajBagimsizSandikDto {
  return {
    id: 501, tur: 3, turMetni: 'İç Sandık', ustKaynakSandikId: 41, uretimeAlindi: false, sandikNo: '15.1',
    ad: 'Trafo iç sandığı', sandikTipi: 'Kontrplak Sandık', adet: 3, boy: null, en: null, yukseklik: null,
    hacimM3: null, ...ek,
  };
}

describe('plan-ic-sandiklari yardımcıları', () => {
  const tamBaglam = { normalSekme: true, kayitEkleYazma: true, olcuGorunur: true };

  it('iç sandıkları ustKaynakSandikId ile gruplar; üst sandığı olmayanı atlar', () => {
    const gruplar = ustSandigaGoreIcSandiklar([
      icSandik({ id: 1 }),
      icSandik({ id: 2, ustKaynakSandikId: 42 }),
      icSandik({ id: 3 }),
      icSandik({ id: 4, ustKaynakSandikId: undefined }),
    ]);
    expect(gruplar.get(41)!.map((s) => s.id)).toEqual([1, 3]);
    expect(gruplar.get(42)!.map((s) => s.id)).toEqual([2]);
    expect(gruplar.size).toBe(2);
    expect(ustSandigaGoreIcSandiklar(null).size).toBe(0);
  });

  it('ekleme koşulu: Normal sekme, kayıt ekleme yazma, ölçü görme ve "Yapılmaz" olmayan kaynak satır', () => {
    expect(icSandikEklenebilirMi(kalem, tamBaglam)).toBeTrue();
    expect(icSandikEklenebilirMi({ ...kalem, ambalajaDahilMi: null }, tamBaglam)).toBeTrue();
    expect(icSandikEklenebilirMi({ ...kalem, ambalajaDahilMi: false }, tamBaglam)).toBeFalse();
    expect(icSandikEklenebilirMi({ ...kalem, kaynakSandikId: undefined }, tamBaglam)).toBeFalse();
    expect(icSandikEklenebilirMi(kalem, { ...tamBaglam, normalSekme: false })).toBeFalse();
    expect(icSandikEklenebilirMi(kalem, { ...tamBaglam, kayitEkleYazma: false })).toBeFalse();
    expect(icSandikEklenebilirMi(kalem, { ...tamBaglam, olcuGorunur: false })).toBeFalse();
  });

  it('istek gövdesi Özel Sandıklar iç sandık formunun tiple gönderdiği gövdedir', () => {
    expect(planIcSandikIstegi(1, 41, sablon, 3, '  Ayşe Usta ')).toEqual({
      tur: 3, projeId: 1, kaynakSandikId: undefined, ustKaynakSandikId: 41, icSandikSablonId: 7,
      uretimeAlindi: false, sandikNo: '', ad: 'Trafo iç sandığı', sandikTipi: 'Kontrplak Sandık', adet: 3,
      boy: 900, en: 600, yukseklik: 500, talimatVeren: 'Ayşe Usta', gerekce: '',
    });
  });

  it('form hatası: tip, tam sayı adet, isteyen ve tip ölçüsü', () => {
    expect(planIcSandikFormHatasi(undefined, 1, 'A')).toBe('IC_ADD_TEMPLATE_REQUIRED');
    expect(planIcSandikFormHatasi(sablon, 0, 'A')).toBe('IC_ADD_QUANTITY_INVALID');
    expect(planIcSandikFormHatasi(sablon, 1.5, 'A')).toBe('IC_ADD_QUANTITY_INVALID');
    expect(planIcSandikFormHatasi(sablon, 2, '  ')).toBe('IC_ADD_REQUESTER_REQUIRED');
    expect(planIcSandikFormHatasi({ ...sablon, en: null }, 2, 'A')).toBe('IC_ADD_TEMPLATE_MEASURE');
    expect(planIcSandikFormHatasi(sablon, 2, 'A')).toBeNull();
  });

  it('tip etiketi ölçüyü yalnız tam geldiğinde yazar', () => {
    expect(icSandikSablonEtiketi(sablon)).toBe('Trafo iç sandığı · Kontrplak Sandık · 900 × 600 × 500 mm');
    expect(icSandikSablonEtiketi({ ...sablon, boy: null })).toBe('Trafo iç sandığı · Kontrplak Sandık');
  });
});

describe('PlanIcSandiklariComponent', () => {
  let api: jasmine.SpyObj<AmbalajService>;
  let toast: jasmine.SpyObj<ToastService>;

  beforeEach(() => {
    api = jasmine.createSpyObj('AmbalajService', ['bagimsizSandikEkle']);
    api.bagimsizSandikEkle.and.returnValue(of({ isSuccess: true, value: icSandik({}) }));
    toast = jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']);
    TestBed.configureTestingModule({
      imports: [PlanIcSandiklariComponent],
      providers: [
        { provide: AmbalajService, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(girdiler: { formAcik?: boolean; talepEdenler?: { id: number; adSoyad: string }[];
    sablonlar?: AmbalajIcSandikSablonDto[]; icSandiklar?: AmbalajBagimsizSandikDto[] } = {}) {
    const fixture = TestBed.createComponent(PlanIcSandiklariComponent);
    fixture.componentRef.setInput('projeId', 1);
    fixture.componentRef.setInput('kalem', kalem);
    fixture.componentRef.setInput('formAcik', girdiler.formAcik ?? true);
    fixture.componentRef.setInput('sablonlar', girdiler.sablonlar ?? [sablon]);
    fixture.componentRef.setInput('talepEdenler', girdiler.talepEdenler ?? [{ id: 3, adSoyad: 'Ayşe Usta' }]);
    fixture.componentRef.setInput('icSandiklar', girdiler.icSandiklar ?? []);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('tip seçenekleri ölçüyle listelenir; tip yoksa bilgi verilir ve Ekle devre dışıdır', () => {
    const { el } = render();
    const secenekler = Array.from(el.querySelectorAll('select[name="icSablon"] option')).map((o) => o.textContent!.trim());
    expect(secenekler).toEqual(['Tip seçin', 'Trafo iç sandığı · Kontrplak Sandık · 900 × 600 × 500 mm']);
    const bos = render({ sablonlar: [] }).el;
    expect(bos.querySelector('.ic-alt__bos')!.textContent).toContain('Aktif iç sandık tipi yok');
    expect((bos.querySelector('.ic-alt__ekle') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('eksik alanda uyarı verir ve istek göndermez', () => {
    const { component } = render();
    component.ekle();
    expect(toast.warning).toHaveBeenCalledWith('Kayıtlı bir iç sandık tipi seçin.');
    component.sablonId.set(7);
    component.ekle();
    expect(toast.warning).toHaveBeenCalledWith('İsteyen kişiyi seçin veya yazın.');
    expect(api.bagimsizSandikEkle).not.toHaveBeenCalled();
  });

  it('kullanıcı listesi boşsa isteyen elle yazılır ve gövdeye girer', () => {
    const { component, fixture, el } = render({ talepEdenler: [] });
    expect(el.querySelector('select[name="icTalepEden"]')).toBeNull();
    expect(el.querySelector('input[name="icTalimatVeren"]')).not.toBeNull();
    component.sablonId.set(7);
    component.adet.set(2);
    component.talimatVeren.set('Mehmet Bey');
    component.ekle();
    fixture.detectChanges();
    expect(api.bagimsizSandikEkle.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      adet: 2,
      talimatVeren: 'Mehmet Bey',
      ustKaynakSandikId: 41,
    }));
  });

  it('başarıda "eklendi" yayılır; 202\'de form kapanır; 202 ve hatada "eklendi" yayılmaz', () => {
    const { component } = render();
    const eklendi = jasmine.createSpy('eklendi');
    const kapat = jasmine.createSpy('kapat');
    component.eklendi.subscribe(eklendi);
    component.kapat.subscribe(kapat);
    component.sablonId.set(7);
    component.adet.set(4);
    component.talepEdenSecildi(3);
    component.ekle();
    expect(eklendi).toHaveBeenCalledTimes(1);
    expect(component.sablonId()).toBeUndefined();
    expect(component.adet()).toBe(1);

    api.bagimsizSandikEkle.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
    component.sablonId.set(7);
    component.talepEdenSecildi(3);
    component.ekle();
    expect(toast.info).toHaveBeenCalledWith('İşlem onay bekliyor.');
    expect(kapat).toHaveBeenCalledTimes(1);
    expect(component.sablonId()).toBeUndefined();
    component.sablonId.set(7);
    component.talepEdenSecildi(3);

    api.bagimsizSandikEkle.and.returnValue(of({ isSuccess: false, error: 'Seçilen dış koli bu projeye ait değildir.' }));
    component.ekle();
    expect(toast.error).toHaveBeenCalledWith('Seçilen dış koli bu projeye ait değildir.');
    expect(eklendi).toHaveBeenCalledTimes(1);
    expect(kapat).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('Vazgeç formu sıfırlar ve "kapat" yayar; "Finans paneli" düğmesi kaydı yayar', () => {
    const sandik = icSandik({});
    const { component, el } = render({ icSandiklar: [sandik] });
    const kapat = jasmine.createSpy('kapat');
    const ac = jasmine.createSpy('ac');
    component.kapat.subscribe(kapat);
    component.finansPaneliAc.subscribe(ac);
    component.sablonId.set(7);
    component.vazgec();
    expect(kapat).toHaveBeenCalled();
    expect(component.sablonId()).toBeUndefined();
    (el.querySelector('.ic-alt__ac') as HTMLButtonElement).click();
    expect(ac).toHaveBeenCalledWith(sandik);
  });

  it('form kapalıyken yalnız liste görünür; aktarılmamış yoksa not gösterilmez', () => {
    const { el } = render({ formAcik: false, icSandiklar: [icSandik({ uretimeAlindi: true })] });
    expect(el.querySelector('.ic-alt__form')).toBeNull();
    expect(el.querySelector('.ic-alt__rozet')!.textContent).toContain('Finansta');
    expect(el.querySelector('.ic-alt__not')).toBeNull();
  });
});
