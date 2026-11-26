import http from 'node:http';

const server = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const payload = body ? JSON.parse(body) : {};
  const messages = payload.messages || [];
  const user = messages.findLast?.((message) => message.role === 'user')?.content || '';
  const isTranslation = messages[0]?.content?.includes('专业技术翻译');
  const content = isTranslation
    ? user.replace(/^这是 README 的第 [^：]+：\n\n/, '').replace(/# Superpowers/, '# Superpowers（中文）')
    : '这是一个用于测试的 AI 项目概览。它验证了概览生成与本地缓存链路。';
  response.writeHead(200, { 'Content-Type': 'application/json' });
  if (request.url?.includes('/api/chat')) {
    response.end(JSON.stringify({ message: { content } }));
  } else {
    response.end(JSON.stringify({ choices: [{ message: { content } }] }));
  }
});
server.listen(3777, '127.0.0.1', () => console.log('mock ai ready on 3777'));
