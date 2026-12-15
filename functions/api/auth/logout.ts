export const onRequestPost: PagesFunction = async () => {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': 'ritmo_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0',
    },
  });
};
