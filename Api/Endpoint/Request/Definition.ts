import type { http } from "cloudly-http"
import { isly } from "isly"
import { typedly } from "typedly"
import { Identity } from "../../Identity"
import type { Request } from "."

export interface Definition {
	parameter: Record<string, isly.Definition>
	search: Record<string, isly.Definition>
	header: Record<string, isly.Definition>
	body?: isly.Definition
}
export namespace Definition {
	export function from<
		C extends object = object, // Context
		S extends Record<string, any> = Record<string, never>, // Search parameters
		P extends Record<string, any> = Record<string, never>, // Path arguments
		H extends Record<keyof http.Request.Header, any> = Record<keyof http.Request.Header, never>, // Headers
		I extends Identity | undefined = Identity, // Identity
		T extends string = string, // Token
		B = never // Body
	>(request: Request.Configuration<C, S, P, H, I, T, B>): Definition {
		return {
			parameter: typedly.Object.map<Record<string, isly.Type>, Record<string, isly.Definition>>(
				request.parameter ?? {},
				([name, type]) => [name, type.definition] as const
			),
			search: typedly.Object.map<Record<string, isly.Type>, Record<string, isly.Definition>>(
				request.search ?? {},
				([name, type]) => [name, type.definition] as const
			),
			header: typedly.Object.map<Record<string, isly.Type>, Record<string, isly.Definition>>(
				request.header ?? {},
				([name, type]) => [name, type.definition] as const
			),
			body: request.body?.definition
		}
	}
}
