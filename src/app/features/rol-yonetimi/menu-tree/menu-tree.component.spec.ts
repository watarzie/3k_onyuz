import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { ConfirmService } from '../../../core/services/confirm.service';
import { YetkiTipi } from '../../../core/constants/enums';
import { AMBALAJ_YETKI } from '../../../core/constants/yetki-kodlari';
import en from '../../../../assets/i18n/en.json';
import tr from '../../../../assets/i18n/tr.json';
import { TranslationService } from '../../../core/services/translation.service';
import { MenuTreeDto } from '../../../shared/models';
import { MenuTreeComponent } from './menu-tree.component';

describe('MenuTreeComponent yetki göstergesi', () => {
  let nextNodeId = 1;
  let confirm: jasmine.SpyObj<ConfirmService>;

  beforeEach(() => {
    nextNodeId = 1;
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    TestBed.configureTestingModule({
      imports: [MenuTreeComponent],
      providers: [
        {
          provide: TranslationService,
          useValue: { translate: (key: string) => ({ 'MENU.TEST_IZIN': 'Test izni' })[key as 'MENU.TEST_IZIN'] ?? key },
        },
        { provide: ConfirmService, useValue: confirm },
      ],
    });
  });

  function node(permission: YetkiTipi): MenuTreeDto {
    return {
      id: ++nextNodeId,
      kod: 'test-izin',
      labelKey: 'MENU.TEST_IZIN',
      icon: '',
      sira: 1,
      yetkiTipiId: permission,
      yetkiTipiMetni: YetkiTipi[permission],
      children: [],
    };
  }

  /** Ağacı bütün dalları açık çizer (düzey kapanması ayrı testte). */
  function render(...roots: MenuTreeDto[]) {
    const fixture = TestBed.createComponent(MenuTreeComponent);
    fixture.componentInstance.nodes = roots;
    fixture.componentInstance.tumunuAc(true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const checkboxes = element.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    const click = (index: number) => {
      checkboxes[index].click();
      fixture.detectChanges();
    };
    return { fixture, element, checkboxes, click };
  }

  it('okuma iznini çizgi, yazma iznini tik olarak gösterir; etiketi çevirir', () => {
    const read = render(node(YetkiTipi.R));
    expect(read.checkboxes[0].indeterminate).toBeTrue();
    expect(read.checkboxes[0].checked).toBeFalse();
    expect(read.element.textContent).toContain('Test izni');

    const write = render(node(YetkiTipi.W));
    expect(write.checkboxes[0].indeterminate).toBeFalse();
    expect(write.checkboxes[0].checked).toBeTrue();
  });

  it('ikon yalnız ana düğümde gösterilir; alt düğümün ikonu çizilmez', () => {
    const root = { ...node(YetkiTipi.W), icon: 'ri-folder-line' };
    const alt = { ...node(YetkiTipi.W), icon: 'ri-list-check-3-line', parent: root };
    root.children = [alt];
    const { element } = render(root);
    const ikonlar = element.querySelectorAll('.node-icon i');
    expect(ikonlar.length).toBe(1);
    expect(ikonlar[0].className).toBe('ri-folder-line');
  });

  it('kök düğüm N → R → W → N döngüsünü izler', () => {
    const root = node(YetkiTipi.N);
    const tree = render(root);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      tree.click(0);
      seen.push(root.yetkiTipiId);
    }

    expect(seen).toEqual([YetkiTipi.R, YetkiTipi.W, YetkiTipi.N, YetkiTipi.R]);
    expect(tree.checkboxes[0].indeterminate).toBeTrue();
    expect(tree.checkboxes[0].checked).toBeFalse();
  });

  it('üst N yapıldığında torunları kapatır; tekrar açılınca eski izinleri geri açmaz', () => {
    const root = node(YetkiTipi.W);
    const child = node(YetkiTipi.W);
    const grandchild = node(YetkiTipi.W);
    const action = node(YetkiTipi.W);
    root.children = [child, action];
    child.children = [grandchild];
    child.parent = root;
    action.parent = root;
    grandchild.parent = child;
    const tree = render(root);

    tree.click(0);
    expect([root, child, grandchild, action].map(item => item.yetkiTipiId))
      .toEqual([YetkiTipi.N, YetkiTipi.N, YetkiTipi.N, YetkiTipi.N]);
    expect(tree.checkboxes[1].disabled).toBeTrue();

    tree.click(0);
    expect(root.yetkiTipiId).toBe(YetkiTipi.R);
    expect([child, grandchild, action].every(item => item.yetkiTipiId === YetkiTipi.N)).toBeTrue();
    expect(tree.checkboxes[1].disabled).toBeFalse();
    expect(tree.checkboxes[2].disabled).toBeTrue();
    expect(tree.checkboxes[3].disabled).toBeFalse();

    tree.click(0);
    expect(root.yetkiTipiId).toBe(YetkiTipi.W);
    expect([child, grandchild, action].every(item => item.yetkiTipiId === YetkiTipi.N)).toBeTrue();
  });

  it('üst R altında ekran ve işlem düğümleri aynı şekilde N ile R arasında kalır', () => {
    const root = node(YetkiTipi.R);
    const screen = node(YetkiTipi.R);
    const action = node(YetkiTipi.N);
    root.children = [screen, action];
    screen.parent = root;
    action.parent = root;
    const tree = render(root);

    tree.click(1);
    expect(screen.yetkiTipiId).toBe(YetkiTipi.N);
    expect(tree.checkboxes[1].checked).toBeFalse();
    expect(tree.checkboxes[1].indeterminate).toBeFalse();
    tree.click(1);
    expect(screen.yetkiTipiId).toBe(YetkiTipi.R);

    tree.click(2);
    expect(action.yetkiTipiId).toBe(YetkiTipi.R);
    tree.click(2);
    expect(action.yetkiTipiId).toBe(YetkiTipi.N);
  });

  it('üst W altında alt düğüm W olabilir; üst kapatılınca alt düğüm de kapanır', () => {
    const root = node(YetkiTipi.W);
    const action = node(YetkiTipi.R);
    root.children = [action];
    action.parent = root;
    const tree = render(root);

    tree.click(1);
    expect(action.yetkiTipiId).toBe(YetkiTipi.W);
    expect(tree.checkboxes[1].checked).toBeTrue();

    tree.click(0);
    expect(root.yetkiTipiId).toBe(YetkiTipi.N);
    expect(action.yetkiTipiId).toBe(YetkiTipi.N);
    expect(tree.checkboxes[1].disabled).toBeTrue();
  });

  it('kök açık, alt düzeydeki dallar kapalı başlar; tümünü aç/kapat bütün dallara uygulanır', () => {
    const root = node(YetkiTipi.W);
    const sekme = node(YetkiTipi.W);
    const islem = node(YetkiTipi.W);
    root.children = [sekme];
    sekme.children = [islem];
    sekme.parent = root;
    islem.parent = sekme;
    const fixture = TestBed.createComponent(MenuTreeComponent);
    const c = fixture.componentInstance;
    c.nodes = [root];
    fixture.detectChanges();
    const kutular = () => (fixture.nativeElement as HTMLElement).querySelectorAll('input[type="checkbox"]').length;
    expect(kutular()).toBe(2);
    expect(c.hepsiAcik()).toBeFalse();

    c.tumunuAc(true);
    fixture.detectChanges();
    expect(kutular()).toBe(3);
    expect(c.hepsiAcik()).toBeTrue();

    c.tumunuAc(false);
    fixture.detectChanges();
    expect(kutular()).toBe(2);

    // Arama sürerken eşleşen düğümün dalı açık gösterilir.
    c.arama = 'test-izin';
    fixture.detectChanges();
    expect(kutular()).toBe(3);
  });

  it('sekme düğümü açıklamasını gösterir; N yapılırken altındaki seçimler için onay ister', fakeAsync(() => {
    const root = node(YetkiTipi.W);
    const sekme = { ...node(YetkiTipi.W), kod: 'finans-sekme-po-fatura' };
    const islem = node(YetkiTipi.W);
    root.children = [sekme];
    sekme.children = [islem];
    sekme.parent = root;
    islem.parent = sekme;
    const tree = render(root);
    expect(tree.element.querySelectorAll('.node-help').length).toBe(1);

    // W → N: vazgeçilirse sekme ve alt seçim aynen kalır.
    confirm.ask.and.returnValue(Promise.resolve(false));
    tree.click(1);
    flushMicrotasks();
    tree.fixture.detectChanges();
    expect(confirm.ask).toHaveBeenCalledTimes(1);
    expect([sekme.yetkiTipiId, islem.yetkiTipiId]).toEqual([YetkiTipi.W, YetkiTipi.W]);
    expect(tree.checkboxes[1].checked).toBeTrue();

    // Onaylanırsa sekme N olur, alt seçim kapanır.
    confirm.ask.and.returnValue(Promise.resolve(true));
    tree.click(1);
    flushMicrotasks();
    tree.fixture.detectChanges();
    expect([sekme.yetkiTipiId, islem.yetkiTipiId]).toEqual([YetkiTipi.N, YetkiTipi.N]);

    // Altında seçim yokken veya N'den açarken onay sorulmaz.
    tree.click(1);
    expect(sekme.yetkiTipiId).toBe(YetkiTipi.R);
    tree.click(1);
    tree.click(1);
    expect(sekme.yetkiTipiId).toBe(YetkiTipi.N);
    expect(confirm.ask).toHaveBeenCalledTimes(2);
  }));

  it('sekme açılınca/yükseltilince aynı seviyedeki alt sekmeler onu izler; kapatılmış alt sekme yükseltmede kapalı kalır', () => {
    const root = node(YetkiTipi.W);
    const sekme = { ...node(YetkiTipi.N), kod: 'finans-sekme-is-takibi' };
    const aylik = { ...node(YetkiTipi.N), kod: 'finans-sekme-is-takibi-aylik' };
    const arama = { ...node(YetkiTipi.N), kod: 'finans-sekme-is-takibi-arama' };
    const islem = node(YetkiTipi.N);
    root.children = [sekme];
    sekme.children = [aylik, arama, islem];
    sekme.parent = root;
    [aylik, arama, islem].forEach((c) => (c.parent = sekme));
    const tree = render(root);

    tree.click(1); // sekme N → R: alt sekmeler R, işlem düğümü N kalır
    expect([sekme.yetkiTipiId, aylik.yetkiTipiId, arama.yetkiTipiId, islem.yetkiTipiId])
      .toEqual([YetkiTipi.R, YetkiTipi.R, YetkiTipi.R, YetkiTipi.N]);

    arama.yetkiTipiId = YetkiTipi.N; // kullanıcı aramayı kapattı
    tree.click(1); // sekme R → W: R olan alt sekme W, kapatılan N kalır
    expect([sekme.yetkiTipiId, aylik.yetkiTipiId, arama.yetkiTipiId]).toEqual([YetkiTipi.W, YetkiTipi.W, YetkiTipi.N]);
  });

  it('Ambalaj kökü altında dört sekme düğümü sekme gibi, kritik işlem düğümü normal yaprak gibi davranır', () => {
    const kod = (k: string, labelKey: string, yetki: YetkiTipi): MenuTreeDto => ({ ...node(yetki), kod: k, labelKey });
    const kok = kod(AMBALAJ_YETKI.Listele, 'MENU.AMBALAJ_URETIM_LISTESI', YetkiTipi.W);
    const uretim = kod(AMBALAJ_YETKI.SekmeUretim, 'MENU.AMBALAJ_SEKME_URETIM', YetkiTipi.N);
    const ozel = kod(AMBALAJ_YETKI.SekmeOzelSandik, 'MENU.AMBALAJ_SEKME_OZEL_SANDIK', YetkiTipi.N);
    const ic = kod(AMBALAJ_YETKI.SekmeIcSandik, 'MENU.AMBALAJ_SEKME_IC_SANDIK', YetkiTipi.N);
    const raporlar = kod(AMBALAJ_YETKI.SekmeRaporlar, 'MENU.AMBALAJ_SEKME_RAPORLAR', YetkiTipi.N);
    const kritik = kod(AMBALAJ_YETKI.KritikIslem, 'MENU.AMBALAJ_KRITIK_ISLEM', YetkiTipi.N);
    const cocuklar = [uretim, ozel, ic, raporlar, kritik];
    kok.children = cocuklar;
    cocuklar.forEach((c) => (c.parent = kok));
    const tree = render(kok);

    // Kök + 5 düğüm; açıklama yalnız dört sekme düğümünde (adında "-sekme-" geçen), kritik işlemde yok.
    expect(tree.checkboxes.length).toBe(6);
    expect(tree.element.querySelectorAll('.node-help').length).toBe(4);
    expect(cocuklar.map((c) => tree.fixture.componentInstance.sekmeDugumu(c)))
      .toEqual([true, true, true, true, false]);
    const kritikSatiri = tree.checkboxes[5].closest('.node-row') as HTMLElement;
    expect(kritikSatiri.querySelector('.node-help')).toBeNull();
    expect(kritikSatiri.textContent).toContain('MENU.AMBALAJ_KRITIK_ISLEM');

    // Kritik işlem N → R → W → N döngüsünü onay sormadan izler; sekme düğümlerini etkilemez.
    tree.click(5);
    expect(kritik.yetkiTipiId).toBe(YetkiTipi.R);
    tree.click(5);
    expect(kritik.yetkiTipiId).toBe(YetkiTipi.W);
    tree.click(5);
    expect(kritik.yetkiTipiId).toBe(YetkiTipi.N);
    expect(cocuklar.slice(0, 4).every((c) => c.yetkiTipiId === YetkiTipi.N)).toBeTrue();
    expect(confirm.ask).not.toHaveBeenCalled();

    // Kök sekmelerin ve kritik işlemin tavanıdır: kök kapanınca hepsi kapanır, kök R iken alt düğüm W olamaz.
    tree.click(1);
    tree.click(1);
    expect(uretim.yetkiTipiId).toBe(YetkiTipi.W);
    tree.click(0); // kök W → N
    expect([kok, ...cocuklar].every((c) => c.yetkiTipiId === YetkiTipi.N)).toBeTrue();
    tree.click(0); // kök N → R
    tree.click(5);
    expect(kritik.yetkiTipiId).toBe(YetkiTipi.R);
    tree.click(5);
    expect(kritik.yetkiTipiId).toBe(YetkiTipi.N);
  });

  it('Ambalaj sekme ve kritik işlem etiketleri TR ve EN sözlükte vardır; eski ayrıntılı etiketler yoktur', () => {
    const anahtarlar = ['AMBALAJ_SEKME_URETIM', 'AMBALAJ_SEKME_OZEL_SANDIK', 'AMBALAJ_SEKME_IC_SANDIK',
      'AMBALAJ_SEKME_RAPORLAR', 'AMBALAJ_KRITIK_ISLEM'];
    const menuTr = tr.MENU as Record<string, string>;
    const menuEn = en.MENU as Record<string, string>;
    expect(anahtarlar.filter((k) => !menuTr[k] || !menuEn[k])).toEqual([]);
    const eski = /^AMBALAJ_(OLCU|M3|SARF|KAYNAK|FORM|KAYIT|DURUM|PLAN|PDF|EXCEL|DAHIL|HARIC|IPTAL)/;
    expect([...Object.keys(menuTr), ...Object.keys(menuEn)].filter((k) => eski.test(k))).toEqual([]);
  });

  it('disabled girdisinde hiçbir düğüm değiştirilemez', () => {
    const root = node(YetkiTipi.R);
    const fixture = TestBed.createComponent(MenuTreeComponent);
    fixture.componentInstance.nodes = [root];
    fixture.componentInstance.disabled = true;
    fixture.detectChanges();

    fixture.componentInstance.onPermissionChange(root);
    expect(root.yetkiTipiId).toBe(YetkiTipi.R);
    expect((fixture.nativeElement as HTMLElement).querySelector('input')!.disabled).toBeTrue();
  });
});
