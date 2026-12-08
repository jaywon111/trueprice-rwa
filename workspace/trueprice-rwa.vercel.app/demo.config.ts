import { defineDemo } from 'video-demo/define';
import { networkIdle } from 'video-demo/ready';

/**
 * A live URL, filmed as it stands: no build, no mocks, no pinned clock. The
 * film is of whatever was served when it ran, so re-film when the page
 * changes rather than expecting yesterday's corpus to still be true.
 */
export default defineDemo({
  name: 'trueprice-rwa.vercel.app',
  site: 'https://trueprice-rwa.vercel.app',

  clock: { timezone: 'UTC', locale: 'en-US' },

  themes: ['dark'],

  entries: {
    app: {
      // TODO: the path on that origin this films, and what "loaded" means for
      // it. `networkIdle` is right for most pages; prefer something the page
      // says about itself once its data has landed.
      path: '/',
      ready: networkIdle(),
    },
  },
});
