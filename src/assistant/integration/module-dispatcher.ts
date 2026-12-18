import { OSIRIS_MODULES, findOsirisModule } from "./module-registry";

export function getModuleStatus() {
  return OSIRIS_MODULES.map(module => ({
    ...module,
    registered: true,
    executable: false,
    note: "Зарегистрирован; запуск требует отдельного адаптера"
  }));
}

export function resolveModule(id: string) {
  return findOsirisModule(id) ?? null;
}
