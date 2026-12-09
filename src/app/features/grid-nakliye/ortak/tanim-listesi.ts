import { DestroyRef, computed, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, debounceTime, map, switchMap } from 'rxjs';
import { ApiResult, PaginatedList, TanimListeSuzgeci } from '../../../shared/models/index';

/** Arama kutusuna yazarken isteğin bekletildiği süre. */
export const ARAMA_GECIKMESI_MS = 300;

/** Sayfa boyutu seçenekleri (sunucu en fazla 100 satır döndürür). */
export const SAYFA_BOYUTLARI: readonly number[] = [25, 50, 100];

/** Boş listenin nedeni; ekrandaki tek cümlelik açıklama buna göre seçilir. */
export type BosListeNedeni = 'arama' | 'pasif-gizli' | 'kayit-yok';

/**
 * Sunucu sayfalı tanım listesinin (araçlar, şoförler) ekran durumu: gecikmeli arama, "pasifleri göster" anahtarı,
 * sayfa/boyut ve son yanıt. İstekler `switchMap` ile sıralanır: eski süzgecin geç gelen yanıtı yenisinin üzerine
 * yazmaz. Süzme ve sayfalama sunucudadır; ekrandaki satırlar yerelde süzülmez.
 */
export class TanimListesi<T extends { id: number }> {
  readonly arama = signal('');
  readonly pasifleriGoster = signal(false);
  readonly sayfa = signal(1);
  readonly boyut = signal(SAYFA_BOYUTLARI[0]);
  readonly sonuc = signal<PaginatedList<T> | null>(null);
  readonly yukleniyor = signal(false);
  /** Son isteğin sunucu hata mesajı; hata yoksa `null`. Mesaj yoksa boş metin (ekran kendi varsayılanını gösterir). */
  readonly hata = signal<string | null>(null);

  readonly satirlar = computed(() => this.sonuc()?.items ?? []);

  /** Ekrandaki sonucu üreten süzgeç (yanıtı gelen son istek); kullanıcının o an yazmakta olduğu metin değil. */
  private readonly sonucSuzgeci = signal<TanimListeSuzgeci>({});
  /**
   * Boş listenin nedeni ekrandaki sonucu üreten süzgeçten türer: kullanıcı aramayı yazarken (istek henüz gitmeden)
   * açıklama eski sonuç için yanlış nedene dönmez.
   */
  readonly bosNedeni = computed<BosListeNedeni>(() => {
    const suzgec = this.sonucSuzgeci();
    return suzgec.arama?.trim() ? 'arama' : suzgec.pasifleriGoster ? 'kayit-yok' : 'pasif-gizli';
  });

  private readonly istek = new Subject<TanimListeSuzgeci>();
  private readonly aramaAkisi = new Subject<void>();

  constructor(
    getir: (suzgec: TanimListeSuzgeci) => Observable<ApiResult<PaginatedList<T>>>,
    destroyRef: DestroyRef,
  ) {
    this.istek
      .pipe(
        switchMap((suzgec) => getir(suzgec).pipe(map((yanit) => ({ yanit, suzgec })))),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(({ yanit, suzgec }) => {
        this.yukleniyor.set(false);
        if (yanit.isSuccess && yanit.value) {
          this.sonuc.set(yanit.value);
          this.sonucSuzgeci.set(suzgec);
          // Sunucu son sayfadan büyük isteği son sayfaya çeker; ekran da o sayfada kalır.
          this.sayfa.set(yanit.value.pageNumber);
          this.hata.set(null);
          return;
        }
        this.sonuc.set(null);
        this.hata.set(yanit.error ?? '');
      });
    this.aramaAkisi.pipe(debounceTime(ARAMA_GECIKMESI_MS), takeUntilDestroyed(destroyRef)).subscribe(() => {
      this.sayfa.set(1);
      this.yukle();
    });
  }

  /** Geçerli süzgeç ve sayfayla listeyi sunucudan çeker. */
  yukle(): void {
    this.yukleniyor.set(true);
    this.istek.next({
      arama: this.arama(),
      pasifleriGoster: this.pasifleriGoster(),
      sayfa: this.sayfa(),
      boyut: this.boyut(),
    });
  }

  /** Yazarken her tuşta istek atılmaz; yazma durunca ilk sayfadan aranır. */
  aramaDegisti(metin: string): void {
    this.arama.set(metin);
    this.aramaAkisi.next();
  }

  pasifleriGosterDegisti(goster: boolean): void {
    this.pasifleriGoster.set(goster);
    this.sayfa.set(1);
    this.yukle();
  }

  sayfaDegisti(sayfa: number): void {
    this.sayfa.set(sayfa);
    this.yukle();
  }

  boyutDegisti(boyut: number): void {
    this.boyut.set(boyut);
    this.sayfa.set(1);
    this.yukle();
  }

  /** Sunucunun döndürdüğü güncel kaydı ekrandaki satırın yerine koyar (sıra ve sayfa değişmez). */
  satirDegistir(kayit: T): void {
    this.sonuc.update((s) => (s ? { ...s, items: s.items.map((satir) => (satir.id === kayit.id ? kayit : satir)) } : s));
  }
}
