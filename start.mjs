import { createMealServer } from './server.mjs';

const port = Number(process.env.PORT || 3000);
const server = createMealServer();
server.listen(port, '127.0.0.1', () => {
  console.log(`부산중앙고등학교 급식표 → http://127.0.0.1:${server.address().port}`);
});
