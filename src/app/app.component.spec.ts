import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  it('se crea', async () => {
    await TestBed.configureTestingModule({ imports: [AppComponent] }).compileComponents();
    const app = TestBed.createComponent(AppComponent).componentInstance;
    expect(app).toBeTruthy();
  });
});
