/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Entorno de test: happy-dom no trae IndexedDB, así que se usa una
// implementación en memoria que respeta las reglas de las transacciones.
import 'fake-indexeddb/auto'

// Silenciar console.warn en tests para reducir ruido
// vi está disponible globalmente con globals: true en vitest.config.ts
(globalThis as any).vi?.spyOn(console, 'warn')?.mockImplementation?.(() => {})
