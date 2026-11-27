import { DOCUMENT, Directive, ElementRef, HostListener, OnDestroy, inject, output } from '@angular/core';

/** Sekme sırasına giren, pencere içindeki etkin öğeler. */
const ODAKLANABILIR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';

/**
 * Araç/şoför penceresinin klavye davranışı (`tz-modal` öğesine konur):
 *  - Pencere açıkken Tab ve Shift+Tab pencerenin içinde döner; odak dışarıdaysa pencereye çekilir. Arkadaki liste
 *    klavyeyle kullanılamaz (fareyi arka plan örtüsü keser).
 *  - Esc, odak nerede olursa olsun `kapatIstendi` olayını verir; kapanıp kapanmayacağına pencere karar verir.
 *  - Pencere açılırken odaktaki öğe saklanır, pencere kaldırılınca odak ona geri verilir. Açan öğe "İşlemler"
 *    menüsünün içindeyse menü kapanınca gizlenir; o durumda odak satırın menü düğmesine döner.
 */
@Directive({ selector: '[appTanimPenceresi]', standalone: true })
export class TanimPenceresiDirective implements OnDestroy {
  private readonly pencere = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  /** Esc'e basıldı. */
  readonly kapatIstendi = output<void>();

  private readonly acan: HTMLElement | null;
  private readonly yedekOdak: HTMLElement | null;

  constructor() {
    const etkin = this.document.activeElement;
    this.acan = etkin instanceof HTMLElement && etkin !== this.document.body ? etkin : null;
    this.yedekOdak = this.acan?.closest('app-islemler-menusu')?.querySelector<HTMLElement>('.islemler-tetik') ?? null;
  }

  @HostListener('document:keydown', ['$event'])
  tusaBasildi(olay: KeyboardEvent): void {
    if (olay.key === 'Escape') {
      this.kapatIstendi.emit();
      return;
    }
    if (olay.key !== 'Tab') return;
    const ogeler = this.odaklanabilirler();
    const ilk = ogeler[0] ?? this.pencere;
    const son = ogeler[ogeler.length - 1] ?? this.pencere;
    const etkin = this.document.activeElement;
    const icinde = etkin instanceof Node && this.pencere.contains(etkin);
    let hedef: HTMLElement | null = null;
    if (!icinde) hedef = olay.shiftKey ? son : ilk;
    else if (olay.shiftKey && (etkin === ilk || etkin === this.pencere)) hedef = son;
    else if (!olay.shiftKey && etkin === son) hedef = ilk;
    if (!hedef) return;
    olay.preventDefault();
    hedef.focus();
  }

  ngOnDestroy(): void {
    if (!this.odakVer(this.acan)) this.odakVer(this.yedekOdak);
  }

  private odaklanabilirler(): HTMLElement[] {
    return Array.from(this.pencere.querySelectorAll<HTMLElement>(ODAKLANABILIR)).filter((oge) => oge.tabIndex >= 0);
  }

  /** Öğe sayfadaysa ve odak alabiliyorsa (gizli değilse) odağı verir. */
  private odakVer(oge: HTMLElement | null): boolean {
    if (!oge?.isConnected || oge.getClientRects().length === 0) return false;
    oge.focus();
    return this.document.activeElement === oge;
  }
}
