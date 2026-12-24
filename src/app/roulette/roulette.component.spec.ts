import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RouletteComponent } from './roulette.component';
import { SoundService } from '../sound.service';

describe('RouletteComponent', () => {
  let fixture: ComponentFixture<RouletteComponent>;
  let roulette: RouletteComponent;
  let sound: jasmine.SpyObj<SoundService>;

  beforeEach(async () => {
    sound = jasmine.createSpyObj('SoundService', ['play']);
    await TestBed.configureTestingModule({ imports: [RouletteComponent], providers: [{ provide: SoundService, useValue: sound }] })
      .compileComponents();
    fixture = TestBed.createComponent(RouletteComponent);
    roulette = fixture.componentInstance;
  });

  it('gira y se detiene en el resultado indicado, y avisa al terminar', fakeAsync(() => {
    const finished: string[] = [];
    roulette.finished.subscribe(item => finished.push(item));
    roulette.items = ['Uno', 'Dos', 'Tres'];
    roulette.result = 1;
    roulette.ngOnChanges();
    expect(sound.play).toHaveBeenCalledWith('spin');

    tick(100);
    expect(roulette.spinning).toBeTrue();
    expect(roulette.done).toBeFalse();
    expect(roulette.offset).toBeCloseTo(-(4 * 3 + 1) * 1.25);

    tick(2400);
    expect(roulette.done).toBeTrue();
    expect(finished).toEqual(['Dos']);
    expect(sound.play).toHaveBeenCalledWith('reveal');
  }));

  it('si se destruye mientras gira, no avisa', fakeAsync(() => {
    const finished: string[] = [];
    roulette.finished.subscribe(item => finished.push(item));
    roulette.items = ['Uno', 'Dos'];
    roulette.ngOnChanges();
    fixture.destroy();
    tick(3000);
    expect(finished).toEqual([]);
  }));
});
