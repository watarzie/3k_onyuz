import { sandikNoKarsilastir, sandikNoSirasiyla } from './sandik-no';

describe('sandikNoKarsilastir', () => {
  it('rakam parçalarını sayı olarak sıralar; boş numara en sonda', () => {
    expect(['10', '', '2', 'S-10', 'S-9'].sort(sandikNoKarsilastir)).toEqual(['2', '10', 'S-9', 'S-10', '']);
  });

  it('null ve undefined numarayı boş gibi en sona koyar', () => {
    expect([null, '3', undefined, '1'].sort(sandikNoKarsilastir)).toEqual(['1', '3', null, undefined]);
  });

  it('baştaki/sondaki boşluğu yok sayar; yalnız boşluk olan numara boş gibi en sonda', () => {
    expect([' 10', '   ', '2 ', ' 1'].sort(sandikNoKarsilastir)).toEqual([' 1', '2 ', ' 10', '   ']);
    expect(sandikNoKarsilastir(' 5 ', '5')).toBe(0);
    expect(sandikNoKarsilastir('  ', null)).toBe(0);
  });

  it('tireli alt numaraları doğal sıralar', () => {
    expect(['2-10', '2-2', '11', '2'].sort(sandikNoKarsilastir)).toEqual(['2', '2-2', '2-10', '11']);
  });
});

describe('sandikNoSirasiyla', () => {
  it('kopyayı sıralar, girdiyi değiştirmez', () => {
    const liste = [{ sandikNo: '10' }, { sandikNo: '1' }, { sandikNo: '2' }];
    expect(sandikNoSirasiyla(liste).map((s) => s.sandikNo)).toEqual(['1', '2', '10']);
    expect(liste.map((s) => s.sandikNo)).toEqual(['10', '1', '2']);
  });
});
