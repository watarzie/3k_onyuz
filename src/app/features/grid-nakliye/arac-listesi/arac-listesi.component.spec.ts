import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { AracService } from '../../../core/services/arac.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AracDto, AracTipi, PaginatedList } from '../../../shared/models/index';
import { AracDuzenleComponent } from '../arac-duzenle/arac-duzenle.component';
import { AracListesiComponent } from './arac-listesi.component';

/** Pencerenin yerine geçen sahte bileşen: listenin verdiği girdileri ve dinlediği olayları sınamak için. */
@Component({ selector: 'app-arac-duzenle', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteAracDuzenleComponent {
  readonly kayit = input<AracDto | null>(null);
  readonly listedekiSurum = input<number | null>(null);
  readonly kaydedildi = output<AracDto>();
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();
}

const TIR: AracDto = {
  id: 7, plaka: '34ABC123', plakaGosterim: '34 ABC 123', aracTipi: AracTipi.Cekici, markaModel: 'Jenerik TIR', azamiYukKg: 27000,
  aciklama: 'Kiralık', aktif: true, version: 41,
};
const KAMYONET: AracDto = {
  id: 8, plaka: '06XYZ99', plakaGosterim: '06 XYZ 99', aracTipi: AracTipi.Kamyonet, markaModel: null, azamiYukKg: null,
  aciklama: null, aktif: false, version: 5,
};

const sayfa = (items: AracDto[]): PaginatedList<AracDto> =>
  ({ items, pageNumber: 1, pageSize: 25, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });

describe('AracListesiComponent', () => {
  let api: jasmine.SpyObj<AracService>;
  let fixture: ComponentFixture<AracListesiComponent>;

  /** `yazma` true ise arac-sofor-tanimlari W, değilse yalnız R (ekrana rota guard'ı R ile alır). */
  function kur(yazma: boolean, items: AracDto[] = [TIR, KAMYONET]): AracListesiComponent {
    api = jasmine.createSpyObj<AracService>('AracService', ['liste']);
    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa(items) }));
    TestBed.configureTestingModule({
      imports: [AracListesiComponent],
      providers: [
        { provide: AracService, useValue: api },
        { provide: PermissionService, useValue: { canWrite: (kod: string) => yazma && kod === YETKI.GRID_NAKLIYE.ARAC_SOFOR_TANIMLARI } },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (anahtar: string) => anahtar } },
      ],
    });
    TestBed.overrideComponent(AracListesiComponent, {
      remove: { imports: [AracDuzenleComponent] },
      add: { imports: [SahteAracDuzenleComponent] },
    });
    fixture = TestBed.createComponent(AracListesiComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const satirlar = () => Array.from(kok().querySelectorAll('tbody tr'));
  const hucreler = (satir: Element) => Array.from(satir.querySelectorAll('td')).map((td) => td.textContent!.trim());
  const pencere = () =>
    fixture.debugElement.query((d) => d.componentInstance instanceof SahteAracDuzenleComponent)?.componentInstance as
      SahteAracDuzenleComponent | undefined;

  it('ilk yüklemede listeyi sunucudan sayfalı ister; pasifler varsayılan olarak istenmez', () => {
    kur(false);
    expect(api.liste.calls.allArgs()).toEqual([[{ arama: '', pasifleriGoster: false, sayfa: 1, boyut: 25 }]]);
  });

  it('satırda gösterim plakası, tip etiketi, marka/model, azami yük, açıklama ve durum görünür; boş değer "—" olur', () => {
    kur(false);
    expect(hucreler(satirlar()[0])).toEqual(['34 ABC 123', 'ARAC_SOFOR.TIP_CEKICI', 'Jenerik TIR', '27.000', 'Kiralık', 'ARAC_SOFOR.AKTIF']);
    expect(hucreler(satirlar()[1])).toEqual(['06 XYZ 99', 'ARAC_SOFOR.TIP_KAMYONET', '—', '—', '—', 'ARAC_SOFOR.PASIF']);
    expect(kok().textContent).withContext('normalize plaka ve enum adı ekrana çıkmaz').not.toMatch(/34ABC123|Cekici/);
  });

  it('arama kutusu en çok 100 karakter alır', () => {
    kur(false);
    expect(kok().querySelector('.tl-arama input')!.getAttribute('maxlength')).toBe('100');
  });

  it('yalnız R varken "Yeni araç", "İşlemler" menüsü ve işlem sütunu yoktur; liste yine görünür', () => {
    const c = kur(false);
    expect(satirlar().length).toBe(2);
    expect(kok().querySelector('[data-yeni]')).toBeNull();
    expect(kok().querySelector('[data-duzenle]')).toBeNull();
    expect(kok().querySelector('app-islemler-menusu')).toBeNull();
    expect(kok().querySelectorAll('thead th').length).toBe(6);
    // Düğme olmadan çağrılsa da pencere açılmaz.
    c.yeni();
    c.duzenle(TIR);
    fixture.detectChanges();
    expect(pencere()).toBeUndefined();
  });

  it('W varken "Yeni araç" boş pencereyi, satırın "İşlemler" menüsündeki "Düzenle" o aracın penceresini açar', () => {
    kur(true);
    expect(kok().querySelectorAll('thead th').length).toBe(7);
    const menuler = kok().querySelectorAll('tbody app-islemler-menusu');
    expect(menuler.length).toBe(2);
    expect(menuler[0].querySelector('.islemler-tetik')!.textContent).toContain('ARAC_SOFOR.ISLEMLER');

    kok().querySelector<HTMLButtonElement>('[data-yeni]')!.click();
    fixture.detectChanges();
    expect(pencere()!.kayit()).toBeNull();

    pencere()!.kapandi.emit();
    fixture.detectChanges();
    expect(pencere()).toBeUndefined();
    expect(api.liste).withContext('vazgeçilince liste yenilenmez').toHaveBeenCalledTimes(1);

    menuler[1].querySelector<HTMLButtonElement>('[data-duzenle]')!.click();
    fixture.detectChanges();
    expect([pencere()!.kayit()!.id, pencere()!.kayit()!.version, pencere()!.listedekiSurum()]).toEqual([8, 5, 5]);
  });

  it('pencere açıkken ikinci "Düzenle" ya da "Yeni" yok sayılır: açık pencerenin kaydı değişmez', () => {
    const c = kur(true);
    kok().querySelectorAll<HTMLButtonElement>('[data-duzenle]')[0].click();
    fixture.detectChanges();
    expect(pencere()!.kayit()!.id).toBe(7);

    kok().querySelectorAll<HTMLButtonElement>('[data-duzenle]')[1].click();
    c.duzenle(KAMYONET);
    c.yeni();
    fixture.detectChanges();
    expect([pencere()!.kayit()!.id, pencere()!.kayit()!.version]).toEqual([7, 41]);

    // Yeni kayıt penceresi açıkken de satırdaki "Düzenle" pencereyi başka kayda çevirmez.
    pencere()!.kapandi.emit();
    c.yeni();
    c.duzenle(TIR);
    fixture.detectChanges();
    expect(pencere()!.kayit()).toBeNull();
  });

  it('kayıttan sonra pencere kapanır ve liste sunucudan yenilenir', () => {
    const c = kur(true);
    c.yeni();
    fixture.detectChanges();
    pencere()!.kaydedildi.emit({ ...TIR, id: 9 });
    fixture.detectChanges();
    expect(pencere()).toBeUndefined();
    expect(api.liste).toHaveBeenCalledTimes(2);
  });

  it('pencere 409 bildirince liste yenilenir; pencereye kaydın listedeki güncel sürümü verilir, açık kayıt değişmez', () => {
    const c = kur(true);
    c.duzenle(TIR);
    fixture.detectChanges();
    expect(pencere()!.listedekiSurum()).toBe(41);

    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa([{ ...TIR, markaModel: 'Başkası değiştirdi', version: 42 }]) }));
    pencere()!.cakisma.emit();
    fixture.detectChanges();
    expect(api.liste).toHaveBeenCalledTimes(2);
    expect(kok().textContent).toContain('Başkası değiştirdi');
    expect(pencere()!.kayit()!.version).withContext('açık form eski sürümde kalır; sessizce üzerine yazılmaz').toBe(41);
    expect(pencere()!.listedekiSurum()).withContext('pencere sürümün eskidiğini bundan anlar').toBe(42);

    // Kayıt yenilenen listede yoksa (ör. pasife alınmış ve pasifler gizli) sürüm bilinmez.
    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa([KAMYONET]) }));
    pencere()!.cakisma.emit();
    fixture.detectChanges();
    expect(pencere()!.listedekiSurum()).toBeNull();
  });

  it('"Pasifleri göster" anahtarı listeyi pasiflerle ve ilk sayfadan yeniden ister', () => {
    kur(false);
    const anahtar = kok().querySelector<HTMLInputElement>('[data-pasifleri-goster]')!;
    anahtar.checked = true;
    anahtar.dispatchEvent(new Event('change'));
    expect(api.liste.calls.mostRecent().args).toEqual([{ arama: '', pasifleriGoster: true, sayfa: 1, boyut: 25 }]);
  });

  it('liste hatası isSuccess: false olarak gelir: sunucu mesajı gösterilir, "Tekrar dene" yeniden ister', () => {
    kur(false);
    api.liste.and.returnValue(of({ isSuccess: false, error: 'Sunucuya bağlanılamıyor.', statusCode: 0 }));
    fixture.componentInstance.liste.yukle();
    fixture.detectChanges();
    expect(kok().querySelector('[data-liste-hatasi]')!.textContent).toContain('Sunucuya bağlanılamıyor.');
    expect(kok().querySelector('table')).toBeNull();

    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa([TIR]) }));
    kok().querySelector<HTMLButtonElement>('.tl-durum--hata button')!.click();
    fixture.detectChanges();
    expect(satirlar().length).toBe(1);
  });

  it('boş listede boş durum gösterilir; tablo ve sayfalayıcı çizilmez', () => {
    kur(true, []);
    expect(kok().querySelector('.tl-bos')!.textContent).toContain('ARAC_SOFOR.BOS_PASIF_GIZLI');
    expect(kok().querySelector('table')).toBeNull();
    expect(kok().querySelector('app-server-pager')).toBeNull();
  });
});
