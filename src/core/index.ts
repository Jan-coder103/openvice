/** R032: plain startup data; no renderer, physics engine or DOM objects cross this port. */
export interface DependencyVersions {
  readonly rendering: string;
  readonly physics: string;
}

export interface StartupDependencies {
  readonly checkRendering: () => string;
  readonly initializePhysics: () => Promise<string>;
}

/** Failures propagate to the composition root, which owns user-facing reporting. */
export async function initializeApplication(
  dependencies: StartupDependencies,
): Promise<DependencyVersions> {
  const rendering = dependencies.checkRendering();
  const physics = await dependencies.initializePhysics();
  return { rendering, physics };
}
