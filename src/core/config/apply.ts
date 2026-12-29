import type { Layer, Settings } from './types.ts';

/** Puts one layer of settings on top of another. Help changes part by part. */
export function apply(base: Settings, layer: Layer): Settings {
  const { help, steps: _steps, pass: _pass, ...rest } = layer;
  const out: Settings = { ...base, ...rest };
  if (help) {
    out.help = {
      ...base.help,
      ...help,
      new: { ...base.help.new, ...help.new },
      settling: { ...base.help.settling, ...help.settling },
      solid: { ...base.help.solid, ...help.solid },
    };
  }
  return out;
}
