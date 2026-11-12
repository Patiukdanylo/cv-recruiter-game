import { createApp } from './app';
import { loadContent } from './content';

const content = loadContent();
const port = Number(process.env.PORT ?? 3001);
const { httpServer } = createApp();

httpServer.listen(port, () => {
  console.log(`CV Recruiter server on :${port} (${content.cards.length} cards loaded)`);
});
