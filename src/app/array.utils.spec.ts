import { shuffle } from './array.utils';

describe('shuffle', () => {
  it('conserva los mismos elementos', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    expect([...shuffle([...input])].sort()).toEqual(input);
  });

  it('desordena (no siempre devuelve el mismo orden)', () => {
    const orders = new Set(Array.from({ length: 20 }, () => shuffle([1, 2, 3, 4, 5]).join()));
    expect(orders.size).toBeGreaterThan(1);
  });
});
