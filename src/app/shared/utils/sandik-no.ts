/**
 * Sandık numaralarının doğal sırası (1, 2, …, 10; S-9 < S-10): rakam parçaları sayı olarak, metin
 * parçaları Türkçe karşılaştırılır. Sunucudaki `SandikNumarasiComparer`'a yakın bir sıradır, birebir
 * değildir (tarayıcının `localeCompare` kuralları). Baştaki/sondaki boşluk yok sayılır; sandık no'su
 * olmayan (boş ya da yalnız boşluk) değerler en sonda. `Array.prototype.sort` karşılaştırıcısıdır.
 */
export function sandikNoKarsilastir(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const x = (a ?? '').trim();
  const y = (b ?? '').trim();
  if (!x) return y ? 1 : 0;
  if (!y) return -1;
  return x.localeCompare(y, 'tr-TR', { numeric: true });
}

/** Listeyi değiştirmeden sandık no doğal sırasıyla sıralanmış kopyasını döndürür. */
export function sandikNoSirasiyla<T extends { sandikNo?: string | null }>(
  liste: readonly T[],
): T[] {
  return [...liste].sort((a, b) => sandikNoKarsilastir(a.sandikNo, b.sandikNo));
}
