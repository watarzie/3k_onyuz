import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmOptions, ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SoforService } from '../../../core/services/sofor.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, PaginatedList, SoforDto } from '../../../shared/models/index';
import { ARAMA_GECIKMESI_MS } from '../ortak/tanim-listesi';
import { SoforDuzenleComponent } from '../sofor-duzenle/sofor-duzenle.component';
import { SoforListesiComponent } from './sofor-listesi.component';

/** Pencerenin yerine geçen sahte bileşen: listenin verdiği girdileri ve dinlediği olayları sınamak için. */
@Component({ selector: 'app-sofor-duzenle', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteSoforDuzenleComponent {
  readonly kayit = input<SoforDto | null>(null);
  readonly listedekiSurum = input<number | null>(null);
  readonly kaydedildi = output<SoforDto>();
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();
}

// Sentetik kayıtlar; maskeli değerler sunucunun biçimindedir (9 yıldız + son 2 hane).
const AKTIF: SoforDto = {
  id: 1, adSoyad: 'Ayşe Örnek', tcKimlikNoMaskeli: '*********46', kimlikVar: true, aciklama: 'Gece vardiyası', aktif: true, version: 10,
};
const PASIF: SoforDto = {
  id: 2, adSoyad: 'Mehmet <b>Deneme</b>', tcKimlikNoMaskeli: '*********78', kimlikVar: true, aciklama: null, aktif: false, version: 20,
};
const KIMLIKSIZ: SoforDto = {
  id: 3, adSoyad: 'Kimliği Silinmiş', tcKimlikNoMaskeli: null, kimlikVar: false, aciklama: null, aktif: false, version: 30,
};

const sayfa = (items: SoforDto[]): PaginatedList<SoforDto> =>
  ({ items, pageNumber: 1, pageSize: 25, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });

describe('SoforListesiComponent', () => {
  let api: jasmine.SpyObj<SoforService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<SoforListesiComponent>;

  function kur(yazma: boolean, items: SoforDto[] = [AKTIF, PASIF, KIMLIKSIZ]): SoforListesiComponent {
    api = jasmine.createSpyObj<SoforService>('SoforService', ['liste', 'kimlikSil']);
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa(items) }));
    confirm.ask.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [SoforListesiComponent],
      providers: [
        { provide: SoforService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
        { provide: PermissionService, useValue: { canWrite: (kod: string) => yazma && kod === YETKI.GRID_NAKLIYE.ARAC_SOFOR_TANIMLARI } },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (anahtar: string) => anahtar } },
      ],
    });
    TestBed.overrideComponent(SoforListesiComponent, {
      remove: { imports: [SoforDuzenleComponent] },
      add: { imports: [SahteSoforDuzenleComponent] },
    });
    fixture = TestBed.createComponent(SoforListesiComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const satirlar = () => Array.from(kok().querySelectorAll('tbody tr'));
  const aramaKutusu = () => kok().querySelector<HTMLInputElement>('.tl-arama input')!;
  const pencere = () =>
    fixture.debugElement.query((d) => d.componentInstance instanceof SahteSoforDuzenleComponent)?.componentInstance as
      SahteSoforDuzenleComponent | undefined;
  /** Arama kutusuna yazar ve gecikmenin dolmasını bekler (fakeAsync içinde). */
  const ara = (metin: string) => {
    aramaKutusu().value = metin;
    aramaKutusu().dispatchEvent(new Event('input'));
    tick(ARAMA_GECIKMESI_MS);
    fixture.detectChanges();
  };
  /** Onay penceresi ve isteğin sonucu yerleşsin. */
  const yerlessin = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('TC sütununda yalnız sunucunun maskeli değeri görünür; kimlik yoksa "Kimlik yok" yazar', () => {
    kur(false);
    const tc = Array.from(kok().querySelectorAll('[data-tc]')).map((td) => td.textContent!.trim());
    expect(tc).toEqual(['*********46', '*********78', 'ARAC_SOFOR.KIMLIK_YOK']);
    expect(kok().textContent).withContext('ekranda 11 haneli açık numara bulunmaz').not.toMatch(/\d{11}/);
  });

  it('"Kimlik yok" kimlikVar alanından gelir: kimlik kayıtlı ama maskeli değer boşsa nötr "—" gösterilir', () => {
    kur(false, [{ ...AKTIF, tcKimlikNoMaskeli: null, kimlikVar: true }, { ...PASIF, tcKimlikNoMaskeli: '*********78', kimlikVar: false }]);
    const tc = Array.from(kok().querySelectorAll('[data-tc]')).map((td) => td.textContent!.trim());
    expect(tc).toEqual(['—', 'ARAC_SOFOR.KIMLIK_YOK']);
  });

  it('arama kutusu en çok 100 karakter alır', () => {
    kur(false);
    expect(aramaKutusu().getAttribute('maxlength')).toBe('100');
  });

  it('arama rakam taşımaz: rakamlar kutudan silinir, istek parametresine girmez ve "TC ile aranmaz" ipucu çıkar', fakeAsync(() => {
    kur(false);
    ara('Ayşe 10000000146 Örnek');
    expect(aramaKutusu().value).toBe('Ayşe Örnek');
    const suzgec = api.liste.calls.mostRecent().args[0];
    expect(suzgec.arama).toBe('Ayşe Örnek');
    expect(api.liste.calls.allArgs().map(([s]) => s.arama).join('|')).withContext('hiçbir istekte rakam yok').not.toMatch(/\d/);
    expect(kok().querySelector('[data-arama-ipucu]')!.textContent).toContain('ARAC_SOFOR.SOFOR_ARAMA_RAKAM');

    ara('Ayşe Örnek');
    expect(kok().querySelector('[data-arama-ipucu]')).withContext('rakamsız yazınca ipucu kalkar').toBeNull();
  }));

  it('yalnız rakam yazılırsa (ör. TC) kutu boşalır ve istek arama olmadan gider', fakeAsync(() => {
    kur(false);
    ara('10000000146');
    expect(aramaKutusu().value).toBe('');
    expect(api.liste.calls.mostRecent().args[0]).toEqual({ arama: '', pasifleriGoster: false, sayfa: 1, boyut: 25 });
    expect(kok().querySelector('[data-arama-ipucu]')).not.toBeNull();
    expect(kok().textContent).not.toContain('10000000146');
  }));

  it('yalnız R varken "Yeni şoför" ve "İşlemler" menüsü ("Düzenle", "Kimliği sil") yoktur; liste yine görünür', async () => {
    const c = kur(false);
    expect(satirlar().length).toBe(3);
    expect(kok().querySelector('[data-yeni]')).toBeNull();
    expect(kok().querySelector('[data-duzenle]')).toBeNull();
    expect(kok().querySelector('[data-kimlik-sil]')).toBeNull();
    expect(kok().querySelector('app-islemler-menusu')).toBeNull();
    expect(kok().querySelectorAll('thead th').length).toBe(4);
    // Düğme olmadan çağrılsa da pencere açılmaz, onay sorulmaz, istek gitmez.
    c.yeni();
    c.duzenle(AKTIF);
    await c.kimlikSil(PASIF);
    fixture.detectChanges();
    expect(pencere()).toBeUndefined();
    expect(confirm.ask).not.toHaveBeenCalled();
    expect(api.kimlikSil).not.toHaveBeenCalled();
  });

  it('W varken her satırın "İşlemler" menüsünde "Düzenle" vardır; "Kimliği sil" yalnız pasif ve kimliği kayıtlı şoförde çıkar', () => {
    kur(true);
    const islemler = satirlar().map((tr) => {
      const menu = tr.querySelector('app-islemler-menusu .islemler-panel')!;
      return [!!menu.querySelector('[data-duzenle]'), !!menu.querySelector('[data-kimlik-sil]')];
    });
    expect(islemler).toEqual([[true, false], [true, true], [true, false]]);
    kok().querySelector<HTMLButtonElement>('[data-yeni]')!.click();
    fixture.detectChanges();
    expect(pencere()!.kayit()).toBeNull();
  });

  it('"Düzenle" o şoförün penceresini açar; kayıttan sonra liste yenilenir, 409 bildiriminde de yenilenir', () => {
    kur(true);
    kok().querySelectorAll<HTMLButtonElement>('[data-duzenle]')[0].click();
    fixture.detectChanges();
    expect([pencere()!.kayit()!.id, pencere()!.kayit()!.version, pencere()!.listedekiSurum()]).toEqual([1, 10, 10]);

    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa([{ ...AKTIF, version: 11 }, PASIF]) }));
    pencere()!.cakisma.emit();
    fixture.detectChanges();
    expect(api.liste).toHaveBeenCalledTimes(2);
    expect(pencere()).withContext('409 sonrası pencere sunucu mesajıyla açık kalır').toBeDefined();
    expect([pencere()!.kayit()!.version, pencere()!.listedekiSurum()]).toEqual([10, 11]);

    pencere()!.kaydedildi.emit(AKTIF);
    fixture.detectChanges();
    expect(pencere()).toBeUndefined();
    expect(api.liste).toHaveBeenCalledTimes(3);
  });

  it('pencere açıkken ikinci "Düzenle" ya da "Yeni" yok sayılır: açık pencerenin şoförü değişmez', () => {
    const c = kur(true);
    kok().querySelectorAll<HTMLButtonElement>('[data-duzenle]')[0].click();
    fixture.detectChanges();
    kok().querySelectorAll<HTMLButtonElement>('[data-duzenle]')[1].click();
    c.duzenle(KIMLIKSIZ);
    c.yeni();
    fixture.detectChanges();
    expect([pencere()!.kayit()!.id, pencere()!.kayit()!.version]).toEqual([1, 10]);
  });

  it('"Kimliği sil" önce onay ister: uyarı metni ve şoför adı düz metin olarak sorulur; vazgeçilirse istek gitmez', async () => {
    kur(true);
    confirm.ask.and.resolveTo(false);
    kok().querySelector<HTMLButtonElement>('[data-kimlik-sil]')!.click();
    await yerlessin();
    const secenek = confirm.ask.calls.mostRecent().args[0] as ConfirmOptions;
    expect(secenek.type).toBe('danger');
    expect(secenek.message).toContain('ARAC_SOFOR.KIMLIK_SIL_ONAY');
    expect(secenek.message).withContext('ad HTML olarak işlenmez').toContain('Mehmet &lt;b&gt;Deneme&lt;/b&gt;');
    expect(api.kimlikSil).not.toHaveBeenCalled();
    expect(fixture.componentInstance.kimlikSilinen()).toBeNull();
  });

  it('onaylanınca kimlik-sil kaydın kimliği ve sürümüyle çağrılır; satır dönen kayıtla yenilenir, liste yeniden çekilmez', async () => {
    kur(true);
    api.kimlikSil.and.returnValue(of({
      isSuccess: true, value: { ...PASIF, tcKimlikNoMaskeli: null, kimlikVar: false, version: 21 },
    }));
    kok().querySelector<HTMLButtonElement>('[data-kimlik-sil]')!.click();
    await yerlessin();
    expect(api.kimlikSil.calls.allArgs()).toEqual([[2, 20]]);
    expect(satirlar()[1].querySelector('[data-tc]')!.textContent).toContain('ARAC_SOFOR.KIMLIK_YOK');
    expect(satirlar()[1].querySelector('[data-kimlik-sil]')).withContext('kimliği silinen satırda işlem kalkar').toBeNull();
    expect(toast.success).toHaveBeenCalledOnceWith('ARAC_SOFOR.KIMLIK_SILINDI');
    expect(api.liste).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.liste.satirlar()[1].version).toBe(21);
  });

  it('istek sürerken ikinci kimlik silme başlatılamaz; satır menüleri kapalıdır', async () => {
    kur(true, [PASIF, { ...PASIF, id: 5, adSoyad: 'İkinci Pasif' }]);
    const yanit = new Subject<ApiResult<SoforDto>>();
    api.kimlikSil.and.returnValue(yanit);
    const tetikler = () => Array.from(kok().querySelectorAll<HTMLButtonElement>('.islemler-tetik'));
    kok().querySelector<HTMLButtonElement>('[data-kimlik-sil]')!.click();
    await yerlessin();
    expect(tetikler().map((d) => d.disabled)).toEqual([true, true]);
    await fixture.componentInstance.kimlikSil(fixture.componentInstance.liste.satirlar()[1]);
    expect(api.kimlikSil).toHaveBeenCalledTimes(1);
    yanit.next({ isSuccess: true, value: { ...PASIF, tcKimlikNoMaskeli: null, kimlikVar: false, version: 21 } });
    yanit.complete();
    fixture.detectChanges();
    expect(tetikler().map((d) => d.disabled)).toEqual([false, false]);
  });

  it('409 (şoför aktif ya da kayıt arada değişti): sunucu mesajı gösterilir ve liste yenilenir; başarı mesajı yok', async () => {
    kur(true);
    api.kimlikSil.and.returnValue(of({
      isSuccess: false, statusCode: 409, error: 'Kimlik yalnız pasif şoförde silinebilir. · Takip: abc-123',
    }));
    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa([AKTIF, { ...PASIF, aktif: true, version: 21 }]) }));
    kok().querySelector<HTMLButtonElement>('[data-kimlik-sil]')!.click();
    await yerlessin();
    expect(toast.error).toHaveBeenCalledOnceWith('Kimlik yalnız pasif şoförde silinebilir. · Takip: abc-123');
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.liste).toHaveBeenCalledTimes(2);
    expect(kok().querySelector('[data-kimlik-sil]')).withContext('yenilenen listede şoför aktiftir').toBeNull();
  });

  it('409 dışındaki hatada mesaj gösterilir, liste yenilenmez; mesajdaki 11 haneli numara yıldızlanır', async () => {
    kur(true);
    api.kimlikSil.and.returnValue(of({ isSuccess: false, statusCode: 400, error: "'10000000078' için kimlik silinemedi." }));
    kok().querySelector<HTMLButtonElement>('[data-kimlik-sil]')!.click();
    await yerlessin();
    expect(toast.error).toHaveBeenCalledOnceWith("'***********' için kimlik silinemedi.");
    expect(api.liste).toHaveBeenCalledTimes(1);
  });

  it('202 (onaya alındı) uygulanmış sayılmaz: başarı mesajı yok, satır değişmez', async () => {
    kur(true);
    api.kimlikSil.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } as unknown as SoforDto }));
    kok().querySelector<HTMLButtonElement>('[data-kimlik-sil]')!.click();
    await yerlessin();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledOnceWith('ARAC_SOFOR.ONAYA_ALINDI');
    expect(satirlar()[1].querySelector('[data-tc]')!.textContent).toContain('*********78');
    expect(api.liste).toHaveBeenCalledTimes(1);
  });
});
