import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import { GridService } from '../../../core/services/grid.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { GridIrsaliyesizSevkParams, GridSevkKaydi, PaginatedList } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { IRSALIYE_SINIRI } from '../ortak/irsaliye-sepeti';

/** Tablodaki kayıt: sepette mi, seçilebilir mi ve ekrana hazır miktar. */
export interface IrsaliyesizSatir {
  readonly kayit: GridSevkKaydi;
  readonly tipAdi: string;
  readonly miktarMetni: string;
  readonly sepette: boolean;
  readonly secilebilir: boolean;
}

/**
 * Grid Sahası "İrsaliyesiz sevk kayıtları" sekmesi: Grid ürünler ekranından sefersiz yapılmış, geri alınmamış sevk
 * kayıtları (`GET api/grid/saha/irsaliyesiz-sevkler`, grid-saha-gorunumu R; sunucu sayfalı, en yeni önce). Seçim açıksa
 * (`secimAcik`: grid-seferleri W) kayıt satırın proje tipinin Grid W'si varsa sepete eklenebilir; sepetin sahibi Grid
 * Sahası ekranıdır. `yenileme` her arttığında liste yeniden çekilir (irsaliye oluşunca bağlanan kayıtlar listeden düşer).
 */
@Component({
  selector: 'app-irsaliyesiz-sevkler',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TranslatePipe, ServerPagerComponent],
  templateUrl: './irsaliyesiz-sevkler.component.html',
  styleUrl: './irsaliyesiz-sevkler.component.scss',
})
export class IrsaliyesizSevklerComponent {
  private readonly gridService = inject(GridService);
  private readonly translation = inject(TranslationService);

  /** Seçim kutuları (grid-seferleri W). */
  readonly secimAcik = input(false);
  /** Kullanıcının Grid W'si olan proje tipleri; kayıt yalnız bunlarda seçilebilir. */
  readonly yazilabilirTipler = input<ReadonlySet<number>>(new Set());
  /** Sepetteki (doğrudan ya da ürün satırının irsaliyesizleriyle) kayıt kimlikleri. */
  readonly sepettekiKayitlar = input<ReadonlySet<number>>(new Set());
  /** Arttıkça liste yeniden çekilir. */
  readonly yenileme = input(0);

  readonly ekle = output<GridSevkKaydi>();
  readonly cikar = output<number>();

  readonly arama = signal('');
  readonly sayfa = signal(1);
  readonly boyut = signal(25);
  readonly sonuc = signal<PaginatedList<GridSevkKaydi> | null>(null);
  readonly yukleniyor = signal(true);
  readonly hata = signal<string | null>(null);

  readonly satirlar = computed<IrsaliyesizSatir[]>(() => {
    const dil = this.translation.currentLang() === 'en' ? 'en-US' : 'tr-TR';
    const sepette = this.sepettekiKayitlar();
    const tipler = this.yazilabilirTipler();
    return (this.sonuc()?.items ?? []).map((kayit) => ({
      kayit,
      tipAdi: projeTipiBaglami(kayit.projeTipiId).ad,
      miktarMetni: `${kayit.miktar.toLocaleString(dil, { maximumFractionDigits: IRSALIYE_SINIRI.ondalik })} ${kayit.birim}`,
      sepette: sepette.has(kayit.id),
      secilebilir: tipler.has(kayit.projeTipiId),
    }));
  });

  private readonly istek = new Subject<GridIrsaliyesizSevkParams>();
  private readonly aramaAkisi = new Subject<void>();

  constructor() {
    this.istek
      .pipe(switchMap((params) => this.gridService.getIrsaliyesizSevkler(params)), takeUntilDestroyed())
      .subscribe((r) => {
        this.yukleniyor.set(false);
        if (r.isSuccess && r.value) {
          this.sonuc.set(r.value);
          this.hata.set(null);
          return;
        }
        this.sonuc.set(null);
        this.hata.set(r.error ?? '');
      });
    this.aramaAkisi.pipe(debounceTime(400), takeUntilDestroyed()).subscribe(() => this.ilkSayfadanYukle());
    // İlk yükleme ve üst ekranın yenileme isteği (yan etki: istek gönderilir).
    effect(() => {
      this.yenileme();
      untracked(() => this.yukle());
    });
  }

  yukle(): void {
    this.yukleniyor.set(true);
    this.istek.next({ arama: this.arama().trim() || undefined, sayfa: this.sayfa(), boyut: this.boyut() });
  }

  aramaYazildi(metin: string): void {
    this.arama.set(metin);
    this.aramaAkisi.next();
  }

  sayfaDegisti(sayfa: number): void {
    this.sayfa.set(sayfa);
    this.yukle();
  }

  boyutDegisti(boyut: number): void {
    this.boyut.set(boyut);
    this.ilkSayfadanYukle();
  }

  /**
   * Kutu değişti; üst ekran eklemeyi reddedebilir (ör. sınır). Değişiklik algılandıktan sonra kutu sepetin gerçek
   * durumuna eşitlenir (reddedilen seçim DOM'da işaretli kalmaz).
   */
  secimDegisti(satir: IrsaliyesizSatir, secili: boolean, kutu?: HTMLInputElement): void {
    if (satir.secilebilir) {
      if (secili) this.ekle.emit(satir.kayit);
      else this.cikar.emit(satir.kayit.id);
    }
    if (kutu) setTimeout(() => (kutu.checked = this.sepettekiKayitlar().has(satir.kayit.id)));
  }

  private ilkSayfadanYukle(): void {
    this.sayfa.set(1);
    this.yukle();
  }
}
