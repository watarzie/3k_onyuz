import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { GridService } from '../../../core/services/grid.service';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSevkKaydi, GridSevkKaydiDurum, GridSevkPartiTuru, PaginatedList } from '../../../shared/models/index';
import { IrsaliyesizSevklerComponent } from './irsaliyesiz-sevkler.component';

function kayit(id: number, ek: Partial<GridSevkKaydi> = {}): GridSevkKaydi {
  return {
    id, projeId: 10, projeNo: 'PA-10', projeTipiId: ProjeTipi.Normal, cekiSatiriId: 500 + id, barkodNo: `B-${id}`,
    urunAciklama: `Ürün ${id}`, sandikNo: '4', birim: 'Adet', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 2.5,
    teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-12-01T10:00:00', sevkEden: 'Ayşe Grid',
    irsaliyeSonrasiEklendi: false, sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: null, ...ek,
  };
}

const sayfa = (items: GridSevkKaydi[]): PaginatedList<GridSevkKaydi> =>
  ({ items, pageNumber: 1, pageSize: 25, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });

describe('IrsaliyesizSevklerComponent', () => {
  let api: jasmine.SpyObj<GridService>;
  let fixture: ComponentFixture<IrsaliyesizSevklerComponent>;
  let eklenen: number[];
  let cikarilan: number[];

  function kur(secimAcik: boolean, items = [kayit(1), kayit(2, { projeNo: 'PA-11', projeTipiId: ProjeTipi.Saha })]) {
    api = jasmine.createSpyObj<GridService>('GridService', ['getIrsaliyesizSevkler']);
    api.getIrsaliyesizSevkler.and.returnValue(of({ isSuccess: true, value: sayfa(items) }));
    TestBed.configureTestingModule({
      imports: [IrsaliyesizSevklerComponent],
      providers: [
        { provide: GridService, useValue: api },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    fixture = TestBed.createComponent(IrsaliyesizSevklerComponent);
    fixture.componentRef.setInput('secimAcik', secimAcik);
    fixture.componentRef.setInput('yazilabilirTipler', new Set([ProjeTipi.Normal]));
    fixture.componentRef.setInput('sepettekiKayitlar', new Set([2]));
    eklenen = [];
    cikarilan = [];
    fixture.componentInstance.ekle.subscribe((k) => eklenen.push(k.id));
    fixture.componentInstance.cikar.subscribe((id) => cikarilan.push(id));
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;

  it('ilk yüklemede sayfa 1, boyut 25 ile istenir; kayıtlar proje, barkod, ürün, miktar, sevk eden ve tarihle listelenir', () => {
    kur(false);
    expect(api.getIrsaliyesizSevkler).toHaveBeenCalledOnceWith({ arama: undefined, sayfa: 1, boyut: 25 });
    const satirlar = kok().querySelectorAll('[data-irsaliyesiz-kayit]');
    expect(satirlar.length).toBe(2);
    const hucreler = Array.from((satirlar[0] as HTMLTableRowElement).cells).map((td) => td.textContent?.replace(/\s+/g, ' ').trim());
    expect(hucreler.slice(0, 2)).toEqual(['PA-10Normal', 'B-1']);
    expect(satirlar[0].querySelector('.isv-tip')?.textContent?.trim()).toBe('Normal');
    expect(hucreler[2]).toContain('Ürün 1');
    expect(satirlar[0].textContent).toContain('2,5 Adet');
    expect(satirlar[0].textContent).toContain('Ayşe Grid');
    expect(satirlar[0].textContent).toContain('01.12.2026 10:00');
    expect(kok().querySelector('[data-kayit-sec]')).withContext('seçim kapalı').toBeNull();
  });

  it('seçim açıkken kutu yalnız Grid W\'si olan tipte açıktır; sepettekiler işaretli; olaylar bildirilir', () => {
    kur(true, [kayit(1), kayit(2), kayit(3, { projeTipiId: ProjeTipi.Saha })]);
    const kutular = Array.from(kok().querySelectorAll<HTMLInputElement>('[data-kayit-sec]'));
    expect(kutular.map((k) => [k.checked, k.disabled])).toEqual([[false, false], [true, false], [false, true]]);
    kutular[0].checked = true;
    kutular[0].dispatchEvent(new Event('change'));
    kutular[1].checked = false;
    kutular[1].dispatchEvent(new Event('change'));
    expect([eklenen, cikarilan]).toEqual([[1], [2]]);
  });

  it('arama beklemeyle ilk sayfadan gider; yenileme girdisi artınca liste yeniden çekilir', fakeAsync(() => {
    const c = kur(false);
    c.sayfaDegisti(2);
    c.aramaYazildi('  vida ');
    tick(400);
    expect(api.getIrsaliyesizSevkler.calls.mostRecent().args[0]).toEqual({ arama: 'vida', sayfa: 1, boyut: 25 });
    const once = api.getIrsaliyesizSevkler.calls.count();
    fixture.componentRef.setInput('yenileme', 1);
    fixture.detectChanges();
    expect(api.getIrsaliyesizSevkler.calls.count()).toBe(once + 1);
  }));

  it('boş listede bilgi, hata durumunda sunucu mesajı gösterilir', () => {
    kur(false, []);
    expect(kok().textContent).toContain('GRID_SAHA.IRS_LISTE_BOS_BASLIK');
    api.getIrsaliyesizSevkler.and.returnValue(of({ isSuccess: false, error: 'Yetkiniz yok.' }));
    fixture.componentInstance.yukle();
    fixture.detectChanges();
    expect(kok().querySelector('[data-irsaliyesiz-hata]')?.textContent?.trim()).toBe('Yetkiniz yok.');
  });
});
