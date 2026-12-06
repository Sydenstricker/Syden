// O TECLADO DO MODO LAN (06/12/2026; a regra de 23/11 reaberta SÓ para o Modo LAN com emuladores, ver o CLAUDE.md e
// desktop/src/comando-lan.js, que decide QUAIS teclas e QUANDO). Aqui só se aperta e solta, pelo SendInput, sem driver.
//
// Pelo SCANCODE, e não pela tecla virtual: os emuladores leem o teclado por DirectInput ou Raw Input, que veem o código
// físico. E com uma trava que não depende do JavaScript: tecla APERTADA só sai se a janela escolhida está em primeiro plano
// (a raiz da janela da frente é a raiz da escolhida). SOLTAR sai sempre, para nada ficar preso em outro programa.
#include <napi.h>
#include <windows.h>

#include <vector>

namespace {

// A marca nas teclas que nós injetamos (dwExtraInfo): "SYDL".
constexpr ULONG_PTR MARCA = 0x5359444C;

HWND RaizDa(HWND h) {
  if (!h) return nullptr;
  HWND raiz = GetAncestor(h, GA_ROOT);
  return raiz ? raiz : h;
}

}  // namespace

// teclado(hwnd, [[scancode, estendida (0/1), apertada (0/1)], ...]) → { naFrente, enviadas }
Napi::Value Teclado(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  if (info.Length() < 2 || !info[0].IsNumber() || !info[1].IsArray()) {
    Napi::TypeError::New(env, "teclado(hwnd, [[scancode, estendida, apertada], ...])").ThrowAsJavaScriptException();
    return env.Null();
  }
  const HWND alvo = reinterpret_cast<HWND>(static_cast<intptr_t>(info[0].As<Napi::Number>().Int64Value()));
  const bool existe = alvo && IsWindow(alvo);
  const bool naFrente = existe && RaizDa(GetForegroundWindow()) == RaizDa(alvo);

  Napi::Array lista = info[1].As<Napi::Array>();
  std::vector<INPUT> entradas;
  const uint32_t n = lista.Length() > 64 ? 64 : lista.Length();
  for (uint32_t i = 0; i < n; i++) {
    Napi::Value v = lista.Get(i);
    if (!v.IsArray()) continue;
    Napi::Array e = v.As<Napi::Array>();
    if (e.Length() < 3) continue;
    const uint32_t sc = e.Get(0u).As<Napi::Number>().Uint32Value();
    const bool estendida = e.Get(1u).As<Napi::Number>().Uint32Value() != 0;
    const bool apertada = e.Get(2u).As<Napi::Number>().Uint32Value() != 0;
    if (sc == 0 || sc > 0x7F) continue;
    if (apertada && !naFrente) continue;  // a trava: apertar, só na janela escolhida
    INPUT in{};
    in.type = INPUT_KEYBOARD;
    in.ki.wScan = static_cast<WORD>(sc);
    in.ki.dwFlags = KEYEVENTF_SCANCODE | (estendida ? KEYEVENTF_EXTENDEDKEY : 0) | (apertada ? 0 : KEYEVENTF_KEYUP);
    in.ki.dwExtraInfo = MARCA;
    entradas.push_back(in);
  }
  UINT enviadas = 0;
  if (!entradas.empty()) enviadas = SendInput(static_cast<UINT>(entradas.size()), entradas.data(), sizeof(INPUT));

  Napi::Object r = Napi::Object::New(env);
  r.Set("existe", Napi::Boolean::New(env, existe));
  r.Set("naFrente", Napi::Boolean::New(env, naFrente));
  r.Set("enviadas", Napi::Number::New(env, enviadas));
  return r;
}

// janelaExiste(hwnd) → { existe, pid, naFrente }: o comando-lan.js confere antes de armar e a cada pedido.
Napi::Value JanelaDoLan(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  const HWND h = info.Length() > 0 && info[0].IsNumber()
                     ? reinterpret_cast<HWND>(static_cast<intptr_t>(info[0].As<Napi::Number>().Int64Value()))
                     : nullptr;
  Napi::Object r = Napi::Object::New(env);
  const bool existe = h && IsWindow(h);
  DWORD pid = 0;
  if (existe) GetWindowThreadProcessId(h, &pid);
  RECT ret{};
  if (existe) GetWindowRect(h, &ret);
  r.Set("existe", Napi::Boolean::New(env, existe));
  r.Set("pid", Napi::Number::New(env, pid));
  r.Set("naFrente", Napi::Boolean::New(env, existe && RaizDa(GetForegroundWindow()) == RaizDa(h)));
  r.Set("x", Napi::Number::New(env, ret.left));
  r.Set("y", Napi::Number::New(env, ret.top));
  r.Set("largura", Napi::Number::New(env, ret.right - ret.left));
  r.Set("altura", Napi::Number::New(env, ret.bottom - ret.top));
  return r;
}
