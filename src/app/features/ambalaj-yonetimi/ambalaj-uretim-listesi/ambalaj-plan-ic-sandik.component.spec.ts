import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AmbalajUretimListesiComponent } from './ambalaj-uretim-listesi.component';
import { PlanIcSandiklariComponent } from '../plan-ic-sandiklari/plan-ic-sandiklari.component';
import { AmbalajService } from '../../../core/services/ambalaj.service';
import { AmbalajYasamDongusuService } from '../../../core/services/ambalaj-yasam-dongusu.service';
import { ProjeService } from '../../../core/services/proje.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  AmbalajBagimsizSandikDto,
  AmbalajIcSandikSablonDto,
  AmbalajUretimPlanDto,
} from '../../../shared/models';

/** Üretim planı penceresinde proje sandığının altına kayıtlı tipten iç sandık ekleme (S4, S7, S8, S9). */
describe('Üretim planı > proje sandığı altına iç sandık', () => {
  let api: jasmine.SpyObj<AmbalajService>;
  let toast: jasmine.SpyObj<ToastService>;
  const allowed = new Set<string>();

  const sablon: AmbalajIcSandikSablonDto = {
    id: 7,
    ad: 'Trafo iç sandığı',
    sandikTipi: 'Kontrplak Sandık',
    boy: 900,
    en: 600,
    yukseklik: 500,
    aktif: true,
    kullanimSayisi: 0,
  };

  function icSandik(ek: Partial<AmbalajBagimsizSandikDto>): AmbalajBagimsizSandikDto {
    return {
      id: 501,
      tur: 3,
      turMetni: 'İç Sandık',
      projeId: 1,
      ustKaynakSandikId: 41,
      icSandikSablonId: 7,
      uretimeAlindi: false,
      sandikNo: '1.1',
      ad: 'Trafo iç sandığı',
      sandikTipi: 'Kontrplak Sandık',
      adet: 3,
      boy: 900,
      en: 600,
      yukseklik: 500,
      hacimM3: null,
      ...ek,
    };
  }

  const temelPlan: AmbalajUretimPlanDto = {
    projeId: 1,
    projeNo: 'SENTETIK',
    musteri: 'Test',
    projeTipiId: 1,
    projeTipiMetni: 'Normal',
    projeSandiklariDurumId: 1,
    ilaveSandiklarDurumId: 1,
    icSandiklarDurumId: 1,
    seciliSandikAdedi: 0,
    seciliHacimM3: null,
    kalemler: [
      {
        id: 11, kaynakSandikId: 41, tur: 1, turMetni: 'Normal', uretimeAlindi: false, sandikNo: '1',
        ad: 'Ana sandık', sandikTipi: 'Ahşap Kapalı', adet: 1, boy: 2000, en: 1200, yukseklik: 1800,
        hacimM3: 1.25, ambalajaDahilMi: true, ambalajKarariOneriliyor: false, uretimDurumu: 1,
      },
      {
        id: 12, kaynakSandikId: 42, tur: 1, turMetni: 'Normal', uretimeAlindi: false, sandikNo: '2',
        ad: 'Hariç sandık', sandikTipi: 'Ahşap Kapalı', adet: 1, boy: 2000, en: 1200, yukseklik: 1800,
        hacimM3: 1.25, ambalajaDahilMi: false, ambalajKarariOneriliyor: false, uretimDurumu: 1,
      },
    ],
  };

  beforeEach(() => {
    allowed.clear();
    ['ambalaj-kayit-ekle', 'ambalaj-olcu-goruntule', 'ambalaj-plan-olustur', 'ambalaj-form-olustur']
      .forEach((kod) => allowed.add(kod));
    api = jasmine.createSpyObj('AmbalajService', [
      'getProjeler',
      'getIcSandikSablonlari',
      'getTalepEdenKullanicilar',
      'getBagimsizSandiklar',
      'getPlan',
      'bagimsizSandikEkle',
    ]);
    api.getProjeler.and.returnValue(of({
      isSuccess: true,
      value: { items: [], pageNumber: 1, pageSize: 15, totalCount: 0, totalPages: 0 },
    }));
    api.getIcSandikSablonlari.and.returnValue(of({ isSuccess: true, value: [sablon] }));
    api.getTalepEdenKullanicilar.and.returnValue(of({
      isSuccess: true,
      value: [{ id: 3, adSoyad: 'Ayşe Usta' }],
    }));
    api.getBagimsizSandiklar.and.returnValue(of({
      isSuccess: true,
      value: { items: [], pageNumber: 1, pageSize: 25, totalCount: 0, totalPages: 0 },
    }));
    api.getPlan.and.returnValue(of({ isSuccess: true, value: structuredClone(temelPlan) }));
    api.bagimsizSandikEkle.and.returnValue(of({ isSuccess: true, value: icSandik({}) }));
    toast = jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']);
    const yasam = jasmine.createSpyObj('AmbalajYasamDongusuService', [
      'formlar',
      'formOlustur',
      'formIndir',
      'durum',
    ]);
    yasam.formlar.and.returnValue(of({ isSuccess: true, value: [] }));
    TestBed.configureTestingModule({
      imports: [AmbalajUretimListesiComponent],
      providers: [
        provideRouter([]),
        { provide: AmbalajService, useValue: api },
        { provide: AmbalajYasamDongusuService, useValue: yasam },
        { provide: ProjeService, useValue: jasmine.createSpyObj('ProjeService', ['getProjeDropdownListesi']) },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (kod: string) => allowed.has(kod),
            canWrite: (kod: string) => allowed.has(kod),
          },
        },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(plan: AmbalajUretimPlanDto = temelPlan, kuyruk: 'normal' | 'tamamlanan' = 'normal') {
    const fixture = TestBed.createComponent(AmbalajUretimListesiComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.aktifKuyruk.set(kuyruk);
    component.planOpen.set(true);
    component.plan.set(structuredClone(plan));
    fixture.detectChanges();
    const drawer = () => fixture.nativeElement.querySelector('.plan-drawer') as HTMLElement;
    const satirlar = () => Array.from(drawer().querySelectorAll('.crate-table tbody tr')) as HTMLElement[];
    const ekleDugmeleri = () => Array.from(drawer().querySelectorAll('.ic-sandik-ekle')) as HTMLButtonElement[];
    const alt = () => fixture.debugElement.query(By.directive(PlanIcSandiklariComponent))
      ?.componentInstance as PlanIcSandiklariComponent | undefined;
    return { fixture, component, drawer, satirlar, ekleDugmeleri, alt };
  }

  it('düğme Normal sekmede, kayıt ekleme ve ölçü izniyle yalnız "Dahil" satırda görünür (S8)', () => {
    const { satirlar, ekleDugmeleri } = render();
    expect(ekleDugmeleri().length).toBe(1);
    expect(satirlar()[0].querySelector('.ic-sandik-ekle')!.textContent).toContain('İç sandık ekle');
    expect(satirlar()[1].querySelector('.ic-sandik-ekle')).toBeNull();
  });

  it('ölçü izni (S4) veya kayıt ekleme yazma izni yoksa düğme gösterilmez', () => {
    allowed.delete('ambalaj-olcu-goruntule');
    expect(render().ekleDugmeleri().length).toBe(0);
    allowed.add('ambalaj-olcu-goruntule');
    allowed.delete('ambalaj-kayit-ekle');
    expect(render().ekleDugmeleri().length).toBe(0);
  });

  it('Üretimi Tamamlanan sekmede düğme yoktur; kayıtlı iç sandıklar yine listelenir', () => {
    const { ekleDugmeleri, drawer } = render({ ...temelPlan, icSandiklar: [icSandik({})] }, 'tamamlanan');
    expect(ekleDugmeleri().length).toBe(0);
    expect(drawer().querySelector('.ic-alt__satir')!.textContent).toContain('1.1');
  });

  it('iç sandıklar üst sandık eşleşmesiyle satırın altında listelenir; rozet ve not gösterilir (S7)', () => {
    const { satirlar } = render({
      ...temelPlan,
      icSandiklar: [
        icSandik({}),
        icSandik({ id: 502, sandikNo: '1.2', ad: 'Katlanır iç', sandikTipi: 'İç Sandık Katlanır', adet: 1,
          uretimeAlindi: true }),
        icSandik({ id: 503, sandikNo: '9.1', ustKaynakSandikId: 999 }),
      ],
    });
    const tumu = satirlar();
    expect(tumu.length).toBe(3);
    expect(tumu[1].classList).toContain('ic-sandik-alt-satir');
    expect(tumu[1].querySelector('td')!.getAttribute('colspan')).toBe('7');
    const icSatirlar = Array.from(tumu[1].querySelectorAll('.ic-alt__satir')) as HTMLElement[];
    expect(icSatirlar.map((s) => s.querySelector('.ic-alt__no')!.textContent!.trim())).toEqual(['1.1', '1.2']);
    expect(icSatirlar[0].textContent).toContain('Trafo iç sandığı');
    expect(icSatirlar[0].textContent).toContain('Kontrplak Sandık · 3 adet');
    expect(icSatirlar[0].querySelector('.ic-alt__rozet')!.textContent).toContain('Finansa aktarılmadı');
    expect(icSatirlar[1].querySelector('.ic-alt__rozet')!.textContent).toContain('Finansta');
    expect(tumu[1].querySelector('.ic-alt__not')!.textContent).toContain('Üretim formu oluşunca finansa aktarılır');
    expect(tumu[2].textContent).toContain('Hariç sandık');
    expect(tumu.some((s) => s.textContent!.includes('9.1'))).toBeFalse();
    // Pencerede geri alma, silme veya düzenleme yoktur.
    expect(tumu[1].querySelectorAll('button').length).toBe(2);
  });

  it('iç sandığı olmayan satırda alt satır yoktur; düğme formu açar ve kapatır', () => {
    const { fixture, satirlar, ekleDugmeleri, alt } = render();
    expect(satirlar().length).toBe(2);
    ekleDugmeleri()[0].click();
    fixture.detectChanges();
    expect(satirlar().length).toBe(3);
    expect(alt()!.formAcik()).toBeTrue();
    expect(satirlar()[1].querySelector('.ic-alt__form')!.textContent).toContain('1 numaralı sandığın içine');
    ekleDugmeleri()[0].click();
    fixture.detectChanges();
    expect(satirlar().length).toBe(2);
  });

  it('Özel Sandıklar iç sandık gövdesiyle ekler; başarıda plan ve projeler yenilenir (S9: tek kayıt, adet)', () => {
    const { fixture, component, ekleDugmeleri, alt } = render();
    spyOn(component, 'loadProjects').and.callThrough();
    ekleDugmeleri()[0].click();
    fixture.detectChanges();
    const form = alt()!;
    form.sablonId.set(7);
    form.adet.set(3);
    form.talepEdenSecildi(3);
    form.ekle();
    fixture.detectChanges();

    expect(api.bagimsizSandikEkle).toHaveBeenCalledOnceWith({
      tur: 3,
      projeId: 1,
      kaynakSandikId: undefined,
      ustKaynakSandikId: 41,
      icSandikSablonId: 7,
      uretimeAlindi: false,
      sandikNo: '',
      ad: 'Trafo iç sandığı',
      sandikTipi: 'Kontrplak Sandık',
      adet: 3,
      boy: 900,
      en: 600,
      yukseklik: 500,
      talimatVeren: 'Ayşe Usta',
      gerekce: '',
    });
    expect(toast.success).toHaveBeenCalledWith('İç sandık eklendi.');
    expect(api.getPlan).toHaveBeenCalledWith(1, undefined, 1);
    expect(component.loadProjects).toHaveBeenCalled();
    expect(component.icFormKaynakSandikId()).toBeNull();
  });

  it('202 dönerse başarı mesajı ve plan yenileme yoktur; form kapanır (ikinci onay talebi açılmaz)', () => {
    api.bagimsizSandikEkle.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
    const { fixture, component, ekleDugmeleri, alt } = render();
    spyOn(component, 'loadProjects').and.callThrough();
    ekleDugmeleri()[0].click();
    fixture.detectChanges();
    alt()!.sablonId.set(7);
    alt()!.talepEdenSecildi(3);
    alt()!.ekle();
    expect(toast.info).toHaveBeenCalledWith('İşlem onay bekliyor.');
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.getPlan).not.toHaveBeenCalled();
    expect(component.loadProjects).not.toHaveBeenCalled();
    expect(component.icFormKaynakSandikId()).toBeNull();
    expect(api.bagimsizSandikEkle).toHaveBeenCalledTimes(1);
  });

  it('üretim formu sonrası plan yenilenince rozet "Finansta" olur', () => {
    const { fixture, component, drawer } = render({ ...temelPlan, icSandiklar: [icSandik({})] });
    expect(drawer().querySelector('.ic-alt__rozet')!.textContent).toContain('Finansa aktarılmadı');
    api.getPlan.and.returnValue(of({
      isSuccess: true,
      value: { ...structuredClone(temelPlan), icSandiklar: [icSandik({ uretimeAlindi: true })] },
    }));
    component.yasamDongusuDegisti();
    fixture.detectChanges();
    expect(drawer().querySelector('.ic-alt__rozet')!.textContent).toContain('Finansta');
    expect(drawer().querySelector('.ic-alt__not')).toBeNull();
  });

  it('"Finans paneli" kaydın panelini plan üstünde açar; sekme, arama ve Özel filtreleri değişmez', () => {
    const { fixture, component, drawer } = render({ ...temelPlan, icSandiklar: [icSandik({})] });
    component.aramaDegisti('PRJ');
    const listeIstegi = api.getBagimsizSandiklar.calls.count();
    (drawer().querySelector('.ic-alt__ac') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.bagimsizYasam()!.id).toBe(501);
    const modal = fixture.nativeElement.querySelector('.ozel-uretim-modal') as HTMLElement;
    expect(modal.textContent).toContain('1.1');
    expect(modal.querySelector('app-uretim-yasam-dongusu')).not.toBeNull();
    expect(component.planOpen()).toBeTrue();
    expect(component.aktifKuyruk()).toBe('normal');
    expect(component.searchTerm()).toBe('PRJ');
    expect(component.ozelTurFiltresi()).toBe(0);
    expect(component.ozelFinansDurumu()).toBe('bekleyen');
    expect(api.getBagimsizSandiklar.calls.count()).toBe(listeIstegi);
  });

  it('panelde işlem uygulanınca plan yenilenir ve panel güncel kayıtla kalır; Özel listesi istenmez', () => {
    const { fixture, component, drawer } = render({ ...temelPlan, icSandiklar: [icSandik({})] });
    (drawer().querySelector('.ic-alt__ac') as HTMLButtonElement).click();
    fixture.detectChanges();
    api.getPlan.and.returnValue(of({
      isSuccess: true,
      value: { ...structuredClone(temelPlan), icSandiklar: [icSandik({ uretimeAlindi: true })] },
    }));
    const listeIstegi = api.getBagimsizSandiklar.calls.count();
    component.bagimsizYasamDegisti();
    fixture.detectChanges();
    expect(api.getPlan).toHaveBeenCalledWith(1, undefined, 1);
    expect(component.bagimsizYasam()!.uretimeAlindi).toBeTrue();
    expect(drawer().querySelector('.ic-alt__rozet')!.textContent).toContain('Finansta');
    expect(api.getBagimsizSandiklar.calls.count()).toBe(listeIstegi);
  });
});
