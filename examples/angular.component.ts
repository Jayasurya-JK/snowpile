import { AfterViewInit, Component, NgZone, OnDestroy, inject } from '@angular/core';
import { startSnow, SnowController } from 'snowpile';

@Component({
  selector: 'app-chat',
  standalone: true,
  template: `
    <div class="message" data-snow>Hello!</div>
    <input data-snow data-snowman placeholder="Type a message" />
  `,
})
export class ChatComponent implements AfterViewInit, OnDestroy {
  private zone = inject(NgZone);
  private snow?: SnowController;

  ngAfterViewInit() {
    // Outside Angular, so the animation does not trigger change detection every frame
    this.zone.runOutsideAngular(() => (this.snow = startSnow()));
  }

  ngOnDestroy() {
    this.snow?.stop();
  }
}
