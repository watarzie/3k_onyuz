import { DestroyRef } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';
import { ApiResult, PaginatedList, TanimListeSuzgeci } from '../../../shared/models/index';
import { ARAMA_GECIKMESI_MS, TanimListesi } from './tanim-listesi';

interface Kayit {
  id: number;
  ad: string;
}

const sayfa = (items: Kayit[], pageNumber = 1): PaginatedList<Kayit> =>
  ({ items, pageNumber, pageSize: 25, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });

describe('TanimListesi', () => {
  let cagrilar: TanimListeSuzgeci[];
  let yanit: (suzgec: TanimListeSuzgeci) => Observable<ApiResult<PaginatedList<Kayit>>>;

  function kur(): TanimListesi<Kayit> {
    cagrilar = [];
    yanit = () => of({ isSuccess: true, value: sayfa([{ id: 1, ad: 'Bir' }]) });
    return new TanimListesi<Kayit>((suzgec) => {
      cagrilar.push(suzgec);
      return yanit(suzgec);
    }, TestBed.inject(DestroyRef));
  }

  it('yukle geçerli süzgeçle sunucudan çeker; pasifler varsayılan olarak gizlidir', () => {
    const liste = kur();
    liste.yukle();
    expect(cagrilar).toEqual([{ arama: '', pasifleriGoster: false, sayfa: 1, boyut: 25 }]);
    expect([liste.satirlar().map((k) => k.id), liste.yukleniyor(), liste.hata()]).toEqual([[1], false, null]);
  });

  it('arama yazılırken istek bekletilir; yazma durunca tek istek ilk sayfadan gider', fakeAsync(() => {
    const liste = kur();
    liste.sayfa.set(3);
    liste.aramaDegisti('a');
    tick(ARAMA_GECIKMESI_MS - 1);
    liste.aramaDegisti('ay');
    tick(ARAMA_GECIKMESI_MS - 1);
    expect(cagrilar).toEqual([]);
    tick(1);
    expect(cagrilar).toEqual([{ arama: 'ay', pasifleriGoster: false, sayfa: 1, boyut: 25 }]);
  }));

  it('pasif anahtarı ve boyut değişince ilk sayfaya dönülür; sayfa değişimi sayfayı korur', () => {
    const liste = kur();
    liste.sayfaDegisti(4);
    liste.pasifleriGosterDegisti(true);
    liste.sayfaDegisti(2);
    liste.boyutDegisti(50);
    expect(cagrilar.map((c) => [c.pasifleriGoster, c.sayfa, c.boyut])).toEqual([
      [false, 4, 25], [true, 1, 25], [true, 2, 25], [true, 1, 50],
    ]);
  });

  it('eski isteğin geç gelen yanıtı yeni isteğin sonucunun üzerine yazmaz', () => {
    const liste = kur();
    const eski = new Subject<ApiResult<PaginatedList<Kayit>>>();
    yanit = () => eski;
    liste.yukle();
    yanit = () => of({ isSuccess: true, value: sayfa([{ id: 2, ad: 'Yeni' }]) });
    liste.pasifleriGosterDegisti(true);
    eski.next({ isSuccess: true, value: sayfa([{ id: 1, ad: 'Eski' }]) });
    expect(liste.satirlar().map((k) => k.ad)).toEqual(['Yeni']);
  });

  it('sunucu sayfayı son sayfaya çekerse ekran da o sayfada kalır', () => {
    const liste = kur();
    yanit = () => of({ isSuccess: true, value: sayfa([{ id: 1, ad: 'Bir' }], 2) });
    liste.sayfaDegisti(9);
    expect(liste.sayfa()).toBe(2);
  });

  it('hata sonucu (isSuccess: false) hata durumuna geçirir; yeniden yükleme hatayı temizler', () => {
    const liste = kur();
    yanit = () => of({ isSuccess: false, error: 'Sunucuya bağlanılamıyor.' });
    liste.yukle();
    expect([liste.sonuc(), liste.hata(), liste.yukleniyor()]).toEqual([null, 'Sunucuya bağlanılamıyor.', false]);
    yanit = () => of({ isSuccess: false });
    liste.yukle();
    expect(liste.hata()).withContext('mesajsız hata boş metindir; ekran kendi varsayılanını gösterir').toBe('');
    yanit = () => of({ isSuccess: true, value: sayfa([]) });
    liste.yukle();
    expect([liste.hata(), liste.satirlar()]).toEqual([null, []]);
  });

  it('boş listenin nedeni ekrandaki sonucu üreten süzgeçten türer; yazılmakta olan arama metninden değil', fakeAsync(() => {
    const liste = kur();
    yanit = () => of({ isSuccess: true, value: sayfa([]) });
    liste.yukle();
    expect(liste.bosNedeni()).toBe('pasif-gizli');

    liste.aramaDegisti('ay');
    expect(liste.bosNedeni()).withContext('istek henüz gitmedi; ekrandaki boş liste aramasız sonuçtur').toBe('pasif-gizli');
    tick(ARAMA_GECIKMESI_MS);
    expect(liste.bosNedeni()).toBe('arama');

    liste.aramaDegisti('   ');
    tick(ARAMA_GECIKMESI_MS);
    liste.pasifleriGosterDegisti(true);
    expect(liste.bosNedeni()).toBe('kayit-yok');
  }));

  it('satirDegistir aynı kimlikli satırı sunucunun döndürdüğü kayıtla değiştirir; sıra ve öteki satırlar kalır', () => {
    const liste = kur();
    yanit = () => of({ isSuccess: true, value: sayfa([{ id: 1, ad: 'Bir' }, { id: 2, ad: 'İki' }]) });
    liste.yukle();
    liste.satirDegistir({ id: 2, ad: 'İki (güncel)' });
    expect(liste.satirlar()).toEqual([{ id: 1, ad: 'Bir' }, { id: 2, ad: 'İki (güncel)' }]);
    expect(cagrilar.length).withContext('satır yerinde değişir; liste yeniden çekilmez').toBe(1);
  });
});
