import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AmbalajUretimListesiComponent } from './ambalaj-uretim-listesi.component';
import { UretimYasamDongusuComponent } from '../uretim-yasam-dongusu/uretim-yasam-dongusu.component';
import { AmbalajService } from '../../../core/services/ambalaj.service';
import { AmbalajYasamDongusuService } from '../../../core/services/ambalaj-yasam-dongusu.service';
import { ProjeService } from '../../../core/services/proje.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AmbalajUretimPlanDto } from '../../../shared/models';
import { AMBALAJ_YETKI } from '../../../core/constants/yetki-kodlari';

describe('Üretim planı tek temalı seçim akışı', () => {
  let plans: jasmine.SpyObj<AmbalajService>;
  let lifecycle: jasmine.SpyObj<AmbalajYasamDongusuService>;
  /** Yazma (W) izni verilen sekmeler; W okumayı da kapsar. */
  const allowed = new Set<string>();
  /** Yalnız okuma (R) izni verilen sekmeler. */
  const okunan = new Set<string>();
  const plan: AmbalajUretimPlanDto = {
    projeId: 1,
    projeNo: 'SENTETIK',
    musteri: 'Test',
    projeTipiId: 1,
    projeTipiMetni: 'Normal',
    projeSandiklariDurumId: 2,
    ilaveSandiklarDurumId: 1,
    icSandiklarDurumId: 1,
    seciliSandikAdedi: 1,
    seciliHacimM3: 1.25,
    genelUretimDurumu: 2,
    kalemler: [
      {
        id: 11,
        kaynakSandikId: 41,
        tur: 1,
        turMetni: 'Normal',
        uretimeAlindi: true,
        sandikNo: '1',
        ad: 'Ana sandık',
        sandikTipi: 'Ahşap Kapalı',
        adet: 1,
        boy: 2000,
        en: 1200,
        yukseklik: 1800,
        hacimM3: 1.25,
        ambalajaDahilMi: true,
        ambalajKarariOneriliyor: false,
        m3HesaplanabilirMi: true,
        uretimDurumu: 2,
      },
      {
        id: 12,
        kaynakSandikId: 42,
        tur: 1,
        turMetni: 'Normal',
        uretimeAlindi: false,
        sandikNo: '2',
        ad: 'Hariç sandık',
        sandikTipi: 'Ahşap Kapalı',
        adet: 2,
        boy: 2000,
        en: 1200,
        yukseklik: 1800,
        hacimM3: 2.5,
        ambalajaDahilMi: false,
        ambalajKarariOneriliyor: false,
        m3HesaplanabilirMi: true,
        uretimDurumu: 1,
      },
    ],
  };
  beforeEach(() => {
    allowed.clear();
    okunan.clear();
    allowed.add(AMBALAJ_YETKI.SekmeUretim);
    plans = jasmine.createSpyObj('AmbalajService', ['planKaydet', 'ambalajKarariKaydet']);
    plans.planKaydet.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
    lifecycle = jasmine.createSpyObj('AmbalajYasamDongusuService', [
      'formlar',
      'formOlustur',
      'formIndir',
      'durum',
    ]);
    lifecycle.formlar.and.returnValue(of({ isSuccess: true, value: [] }));
    lifecycle.formOlustur.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
    lifecycle.durum.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
    spyOn(AmbalajUretimListesiComponent.prototype, 'ngOnInit').and.stub();
    TestBed.configureTestingModule({
      imports: [AmbalajUretimListesiComponent],
      providers: [
        provideRouter([]),
        { provide: AmbalajService, useValue: plans },
        { provide: AmbalajYasamDongusuService, useValue: lifecycle },
        { provide: ProjeService, useValue: {} },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (key: string) => allowed.has(key) || okunan.has(key),
            canWrite: (key: string) => allowed.has(key),
          },
        },
        {
          provide: ToastService,
          useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']),
        },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });
  function render() {
    const fixture = TestBed.createComponent(AmbalajUretimListesiComponent);
    fixture.componentInstance.planOpen.set(true);
    fixture.componentInstance.plan.set(structuredClone(plan));
    fixture.detectChanges();
    const child = fixture.debugElement
      .queryAll(By.directive(UretimYasamDongusuComponent))
      .map((e) => e.componentInstance as UretimYasamDongusuComponent)
      .find((c) => c.entegre())!;
    return {
      fixture,
      component: fixture.componentInstance,
      child,
      drawer: fixture.nativeElement.querySelector('.plan-drawer') as HTMLElement,
    };
  }

  it('ham kopya yerine yalnız sandık tablosunu gösterir; plan içinde sürüm geçmişi ve gerekçe alanı yoktur (A2)', () => {
    const { drawer } = render();
    expect(drawer.querySelectorAll('table').length).toBe(1);
    expect(drawer.querySelectorAll('.crate-table tbody tr').length).toBe(2);
    expect(drawer.querySelector('.lifecycle-panel .lifecycle-table')).toBeNull();
    expect(drawer.querySelector('.form-history')).toBeNull();
    expect(drawer.querySelector('.regenerate-choice')).toBeNull();
    expect(drawer.querySelector('.drawer-status select')).toBeNull();
    const alanlar = Array.from(drawer.querySelectorAll('.lifecycle-controls .reason-field input')) as HTMLInputElement[];
    expect(alanlar.map((x) => x.type)).toEqual(['date']);
  });

  it('tek checkbox seçimini hem plan kaydına hem forma aktarır; 202 durum değiştirmez', () => {
    const { fixture, component, child, drawer } = render();
    const checkbox = drawer.querySelector('.crate-table tbody input') as HTMLInputElement;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(child.secim()).toEqual([]);
    expect(child.seciliAdet()).toBe(0);
    component.planKaydet(child.secim());
    expect(plans.planKaydet.calls.mostRecent().args[2]).toEqual([]);
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    child.olustur();
    expect(lifecycle.formOlustur.calls.mostRecent().args[0].kayitIdleri).toEqual([11]);
    expect(component.plan()!.kalemler[0].uretimDurumu).toBe(2);
    expect(
      (drawer.querySelectorAll('.crate-table tbody input')[1] as HTMLInputElement).disabled,
    ).toBeTrue();
  });

  it('kaydedilmemiş parti numarası form öncesi planın kayıtlı seçimiyle kaydedilir; değişmemişse plan kaydı yapılmaz (A2)', () => {
    const { component } = render();
    component.planYuklendi(structuredClone(plan));
    let devam: boolean | undefined;
    component.formOncesiPartiKaydi().subscribe((x) => (devam = x));
    expect(devam).toBeTrue();
    expect(plans.planKaydet).not.toHaveBeenCalled();

    component.firinPartiDegistir(' FP-9 ');
    plans.planKaydet.and.returnValue(of({ isSuccess: true, value: { ...structuredClone(plan), firinPartiNo: 'FP-9' } }));
    devam = undefined;
    component.formOncesiPartiKaydi().subscribe((x) => (devam = x));
    expect(devam).toBeTrue();
    const [projeId, partiNo, seciliIds, grup] = plans.planKaydet.calls.mostRecent().args;
    expect([projeId, partiNo, seciliIds, grup]).toEqual([1, 'FP-9', [41], 1]);

    plans.planKaydet.calls.reset();
    component.formOncesiPartiKaydi().subscribe((x) => (devam = x));
    expect(plans.planKaydet).not.toHaveBeenCalled();
  });

  it('parti kaydı onaya düşerse form oluşturulmaz; parti değişmemişse form plan kaydı olmadan oluşturulur (A2)', () => {
    const { component, child, fixture } = render();
    component.planYuklendi(structuredClone(plan));
    fixture.detectChanges();
    component.firinPartiDegistir('FP-9');
    child.olustur();
    expect(plans.planKaydet).toHaveBeenCalledTimes(1);
    expect(lifecycle.formOlustur).not.toHaveBeenCalled();

    component.planYuklendi(structuredClone(plan));
    child.olustur();
    expect(plans.planKaydet).toHaveBeenCalledTimes(1);
    expect(lifecycle.formOlustur).toHaveBeenCalledTimes(1);
  });

  it('plan çekmecesinde sandık bazlı tamamla/bekleyene al/yeniden aç düğmesi yoktur; tamamlama FB listesindedir (A2)', () => {
    const { drawer } = render();
    expect(drawer.querySelector('.complete-action')).toBeNull();
    expect(drawer.querySelector('.production-row-actions')).toBeNull();
    expect(drawer.querySelectorAll('.production-status').length).toBeGreaterThan(0);
    expect(lifecycle.durum).not.toHaveBeenCalled();
  });

  it('manuel kutuyu form seçimi diye açıklar; plan kaydı kaynak IDs gönderir ve yerel form seçimini korur', () => {
    const { fixture, component, child, drawer } = render();
    const savedPlan: AmbalajUretimPlanDto = {
      ...structuredClone(plan),
      kalemler: [
        { ...plan.kalemler[0], tur: 2 },
        {
          ...plan.kalemler[0],
          id: 21,
          kaynakSandikId: undefined,
          tur: 2,
          sandikNo: 'M-1',
          ad: 'Manuel',
        },
      ],
    };
    component.planGrup.set(2);
    component.plan.set(savedPlan);
    fixture.detectChanges();
    const checkbox = drawer.querySelector('.manual-selection') as HTMLInputElement;
    expect(drawer.querySelector('.manual-selection-field')!.textContent).toContain('Form seçimi');
    const help = 'Manuel sandık seçimi oluşturulacak forma uygulanır.';
    expect(drawer.querySelector('.plan-selection-help')!.textContent).toContain(help);
    expect(
      (drawer.querySelector('.plan-toolbar .primary-action') as HTMLButtonElement).title,
    ).toContain(help);
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    spyOn(component, 'loadProjects').and.stub();
    plans.planKaydet.and.returnValue(of({ isSuccess: true, value: structuredClone(savedPlan) }));
    component.planKaydet(child.secim());
    fixture.detectChanges();
    expect(plans.planKaydet.calls.mostRecent().args[2]).toEqual([41]);
    expect(component.plan()!.kalemler.find((k) => k.id === 21)!.uretimeAlindi).toBeTrue();
    expect(child.secim()).toEqual([11]);
    expect(checkbox.checked).toBeFalse();
    child.olustur();
    expect(lifecycle.formOlustur.calls.mostRecent().args[0].kayitIdleri).toEqual([11]);
  });

  it('normal çekmecede İlave ve İç kayıtlar rozetle görünür; varsayılan seçim Normal grupta kalır, form ve "Yapılmaz" çalışır (707-02)', () => {
    plans.ambalajKarariKaydet.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
    const fixture = TestBed.createComponent(AmbalajUretimListesiComponent);
    fixture.componentInstance.planOpen.set(true);
    fixture.componentInstance.plan.set({
      ...structuredClone(plan),
      kalemler: [
        structuredClone(plan.kalemler[0]),
        { ...structuredClone(plan.kalemler[0]), id: 31, kaynakSandikId: 51, tur: 2, turMetni: 'İlave Sandık', sandikNo: '12',
          uretimeAlindi: false, uretimDurumu: 1, olcuHazir: false },
        { ...structuredClone(plan.kalemler[0]), id: 32, kaynakSandikId: undefined, tur: 3, turMetni: 'İç Sandık',
          sandikNo: '12-IC', ad: 'İç', uretimeAlindi: false, uretimDurumu: 1 },
      ],
    });
    fixture.detectChanges();
    const drawer = fixture.nativeElement.querySelector('.plan-drawer') as HTMLElement;
    const child = fixture.debugElement.queryAll(By.directive(UretimYasamDongusuComponent))
      .map((e) => e.componentInstance as UretimYasamDongusuComponent).find((c) => c.entegre())!;

    const satirlar = drawer.querySelectorAll('.crate-table tbody tr');
    expect(satirlar.length).toBe(2);
    expect(satirlar[0].querySelector('.group-badge')).toBeNull();
    expect(satirlar[1].querySelector('.group-badge')!.textContent).toContain('İlave Sandık');
    expect(satirlar[1].querySelector('.measure-missing')).not.toBeNull();
    expect(drawer.querySelector('.manual-crate .crate-type')!.textContent).toContain('İç Sandık');
    expect(child.secim()).toEqual([11]);

    const ilave = satirlar[1].querySelector('input') as HTMLInputElement;
    ilave.checked = true;
    ilave.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    child.olustur();
    expect(lifecycle.formOlustur.calls.mostRecent().args[0].kayitIdleri).toEqual([11, 31]);

    const yapilmaz = Array.from(satirlar[1].querySelectorAll('button')).find((b) => b.textContent?.includes('Yapılmaz'))!;
    yapilmaz.click();
    expect(plans.ambalajKarariKaydet).toHaveBeenCalledWith(51, false, '');
  });

  it('tamamlama engelleri satırda vurgulanır; plan yenilenince giderilen engel düşer, özel sandık listede kalır', () => {
    const { fixture, component, drawer } = render();
    component.tamamlamaEngelleri.set({ projeId: 1, engeller: [
      { kayitId: 11, kaynakSandikId: 41, sandikNo: '1', grupMetni: 'Normal', ozelSandik: false, neden: 'FormYok', mesaj: '1 (Normal): üretim formu yok' },
      { kayitId: 90, kaynakSandikId: null, sandikNo: 'OZEL-1', grupMetni: 'İlave özel sandık', ozelSandik: true, neden: 'FormYok',
        mesaj: 'OZEL-1 (İlave özel sandık): üretim formu yok' },
    ] });
    fixture.detectChanges();
    expect(drawer.querySelectorAll('.crate-table tbody tr.blocking-row').length).toBe(1);
    expect(drawer.querySelector('.blocking-reason')!.textContent).toContain('Üretim formu yok');
    expect(drawer.querySelector('.completion-blockers')!.textContent).toContain('OZEL-1');

    // 11 numaralı kayıt artık üretimde ve üretime alınmış: form engeli giderilmiştir.
    component.planYuklendi(structuredClone(plan));
    fixture.detectChanges();
    expect(drawer.querySelector('.crate-table tbody tr.blocking-row')).toBeNull();
    expect(component.tamamlamaEngelleri()!.engeller.map((e) => e.kayitId)).toEqual([90]);
  });

  it('Üretim R olan kullanıcı ölçü ve m³ görür; yazma düğmeleri gizlenir, seçim kapalıdır', () => {
    allowed.clear();
    okunan.add(AMBALAJ_YETKI.SekmeUretim);
    const { drawer, child } = render();
    expect(drawer.textContent).toContain('2000 × 1200 × 1800');
    expect(drawer.textContent).toContain('1.250');
    expect(drawer.querySelector('.plan-toolbar .primary-action')).toBeNull();
    expect((drawer.querySelector('.plan-toolbar input') as HTMLInputElement).readOnly).toBeTrue();
    expect(child.secimYetkili()).toBeFalse();
    expect((drawer.querySelector('.crate-table tbody input') as HTMLInputElement).disabled).toBeTrue();
    expect(drawer.querySelector('.lifecycle-controls .primary-action')).toBeNull();
  });

  it('manuel kalemde düzenle Üretim W, sil Üretim W ve kritik işlem W ister', () => {
    const manuelli = (): AmbalajUretimPlanDto => ({
      ...structuredClone(plan),
      kalemler: [{ ...plan.kalemler[0], id: 21, kaynakSandikId: undefined, tur: 2, sandikNo: 'M-1', ad: 'Manuel' }],
    });
    const fixture = TestBed.createComponent(AmbalajUretimListesiComponent);
    fixture.componentInstance.planOpen.set(true);
    fixture.componentInstance.planGrup.set(2);
    fixture.componentInstance.plan.set(manuelli());
    fixture.detectChanges();
    const eylemler = () => fixture.nativeElement.querySelector('.crate-row-actions') as HTMLElement;
    expect(eylemler().querySelector('[title="Düzenle"]')).not.toBeNull();
    expect(eylemler().querySelector('.danger')).toBeNull();

    allowed.add(AMBALAJ_YETKI.KritikIslem);
    const kritikli = TestBed.createComponent(AmbalajUretimListesiComponent);
    kritikli.componentInstance.planOpen.set(true);
    kritikli.componentInstance.planGrup.set(2);
    kritikli.componentInstance.plan.set(manuelli());
    kritikli.detectChanges();
    expect((kritikli.nativeElement as HTMLElement).querySelector('.crate-row-actions .danger')).not.toBeNull();
  });
});
