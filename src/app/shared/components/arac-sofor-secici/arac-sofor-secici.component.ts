import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { GridSeferSecenekleri } from '../../models/index';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Seçili araç ya da şoför: kimlik ve gösterim metni (düzenlemede seferdeki kopyadan gelir). */
export interface AracSoforSecimi {
  id: number;
  metin: string;
}

/** Aramanın en uzun metni (sunucudaki arama sınırının aynası). */
export const ARAC_SOFOR_ARAMA_SINIRI = 100;

/**
 * Seçeneklerin yerel süzgeci (liste sunucudan bütün olarak gelir, sayfasızdır). Büyük/küçük harf ve boşluk fark etmez
 * ("34abc" → "34 ABC 123"); boş arama listeyi olduğu gibi döndürür.
 */
export function secenekSuz<T>(liste: readonly T[], arama: string, metin: (oge: T) => string): T[] {
  const normal = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\s+/g, '');
  const aranan = normal(arama);
  return aranan ? liste.filter((oge) => normal(metin(oge)).includes(aranan)) : [...liste];
}

/**
 * Grid seferinin araç ve şoför seçimi (irsaliye oluşturma ve sefer düzenleme pencereleri). Seçenekler çağıranın
 * `GET api/grid-seferleri/secenekler` yanıtıdır (yalnız aktif araçlar, aktif ve kimlikli şoförler); arama kutusu bu
 * listeyi yerelde süzer, yeni istek atmaz. Seçenekler düz düğme listesidir. Doğrulama çağıranındır: alan hataları çeviri
 * anahtarı olarak gelir.
 */
@Component({
  selector: 'app-arac-sofor-secici',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  templateUrl: './arac-sofor-secici.component.html',
  styleUrl: './arac-sofor-secici.component.scss',
})
export class AracSoforSeciciComponent {
  /** null: seçenekler henüz gelmedi. */
  readonly secenekler = input<GridSeferSecenekleri | null>(null);
  readonly arac = model<AracSoforSecimi | null>(null);
  readonly sofor = model<AracSoforSecimi | null>(null);
  readonly aracHatasi = input<string | null | undefined>(null);
  readonly soforHatasi = input<string | null | undefined>(null);

  readonly SINIR = ARAC_SOFOR_ARAMA_SINIRI;
  readonly aracArama = signal('');
  readonly soforArama = signal('');

  readonly aracSatirlari = computed<AracSoforSecimi[]>(() =>
    secenekSuz(this.secenekler()?.araclar ?? [], this.aracArama(), (a) => a.plakaGosterim)
      .map((a) => ({ id: a.id, metin: a.plakaGosterim })));
  readonly soforSatirlari = computed<AracSoforSecimi[]>(() =>
    secenekSuz(this.secenekler()?.soforler ?? [], this.soforArama(), (s) => s.adSoyad)
      .map((s) => ({ id: s.id, metin: s.adSoyad })));

  private readonly ilkAlan = viewChild<ElementRef<HTMLElement>>('ilkAlan');

  /** İlk alana (araç araması ya da "Değiştir") odaklanır; pencere açılışında çağrılır. */
  odakla(): void {
    this.ilkAlan()?.nativeElement.focus();
  }

  aracSec(satir: AracSoforSecimi): void {
    this.arac.set({ ...satir });
  }

  soforSec(satir: AracSoforSecimi): void {
    this.sofor.set({ ...satir });
  }
}
