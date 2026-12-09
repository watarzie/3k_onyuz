import {
  ChangeDetectionStrategy, Component, computed, inject, input, signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Subject, map, merge, switchMap, tap } from 'rxjs';
import { GridService } from '../../../core/services/grid.service';
import { SandikService } from '../../../core/services/sandik.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  SandikKaliteGecmisiSatiri, SandikKaliteOnayGecmisiDto, sandikKaliteGecmisiSatirlari,
} from '../../models/sandik-kalite-gecmisi.model';
import {
  SANDIK_KALITE_3K_BAGLAMI, SandikKaliteBaglami,
} from '../../models/sandik-kalite-kontrol.model';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Şablonun hazır satırı: durum ve kaldırma türü seçili dilde metin. */
interface KaliteGecmisiGorunumSatiri extends SandikKaliteGecmisiSatiri {
  durumMetni: string;
  turMetni: string | null;
}

/**
 * Sandığın kalite onay geçmişi: kim, ne zaman onayladı; sandığın o anki kapanma tarihi; kim, ne zaman, hangi türle ve
 * hangi gerekçeyle kaldırdı ya da onay sandık geri açıldığı için mi düştü. Salt okunurdur ve kendi başına çalışır
 * (yalnız `sandikId` ister): 3K sandık listesinde pencere içinde, ileride kalite kontrol penceresinde gömülü kullanılır.
 *
 * İzin: sunucu yalnız sandığın proje tipinin 3K/sandık görme iznini ister (kalite W gerekmez); bileşeni açan ekran
 * bu izinle açar. Grid bağlamında (`baglam`, C-23) Grid ucu okunur; o da yalnız tipin Grid R'sini
 * ister. Kullanıcı ve gerekçe metinleri düz metin olarak basılır.
 */
@Component({
  selector: 'app-sandik-kalite-gecmisi',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './sandik-kalite-gecmisi.component.html',
  styleUrl: './sandik-kalite-gecmisi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikKaliteGecmisiComponent {
  readonly sandikId = input.required<number>();
  /** Okunan uç: 3K (`api/sandik`) ya da Grid (`api/grid/{projeId}/sandiklar/{sandikId}`). */
  readonly baglam = input<SandikKaliteBaglami>(SANDIK_KALITE_3K_BAGLAMI);

  private readonly sandikService = inject(SandikService);
  private readonly gridService = inject(GridService);
  private readonly ts = inject(TranslationService);

  readonly gecmis = signal<SandikKaliteOnayGecmisiDto | null>(null);
  readonly yukleniyor = signal(true);
  /** Yükleme başarısız: sunucunun mesajı (takip kodu ekli; yoksa boş metin). Başarıda null. */
  readonly hata = signal<string | null>(null);

  readonly satirlar = computed<KaliteGecmisiGorunumSatiri[]>(() =>
    sandikKaliteGecmisiSatirlari(this.gecmis()?.kayitlar ?? []).map((satir) => ({
      ...satir,
      durumMetni: this.ts.translate(satir.durumAnahtari),
      turMetni: satir.turAnahtari ? this.ts.translate(satir.turAnahtari) : null,
    })));
  readonly kayitSayisiMetni = computed(() =>
    this.ts.translate('SANDIK_KALITE_GECMISI.KAYIT_SAYISI')
      .replace('{n}', String(this.gecmis()?.kayitlar.length ?? 0)));

  private readonly yenile$ = new Subject<void>();

  constructor() {
    // Sandık değişirse ya da yeniden denenirse eski yanıt yenisinin üstüne yazılmaz.
    merge(toObservable(this.sandikId), this.yenile$.pipe(map(() => this.sandikId())))
      .pipe(
        tap((id) => {
          this.yukleniyor.set(true);
          this.hata.set(null);
          if (this.gecmis()?.sandikId !== id) this.gecmis.set(null);
        }),
        switchMap((id) => this.gecmisIstegi(id)),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        this.yukleniyor.set(false);
        if (res.isSuccess && res.value) {
          this.gecmis.set(res.value);
        } else {
          this.gecmis.set(null);
          this.hata.set(res.error ?? '');
        }
      });
  }

  yenile(): void {
    this.yenile$.next();
  }

  /** Grid ucu yalnız Grid bağlamında çağrılır; 3K bağlamında 3K ucu okunur. */
  private gecmisIstegi(sandikId: number) {
    const baglam = this.baglam();
    return baglam.tur === 'grid'
      ? this.gridService.sandikKaliteOnayGecmisi(baglam.projeId, sandikId)
      : this.sandikService.kaliteOnayGecmisi(sandikId);
  }
}
