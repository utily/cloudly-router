import { http } from "cloudly-http"
import { gracely } from "gracely"
import { isly } from "isly"
import { Configuration as _Configuration } from "./Configuration"

export interface Identity {}

export namespace Identity {
	export import Configuration = _Configuration
	export async function verify<I extends Identity | undefined, Context extends object, Token extends string>(
		configurations: Configuration<I, Context, Token>[],
		header: http.Request.Header,
		context: Context
	): Promise<I | gracely.Error | isly.Flaw[]> {
		const filtered = configurations.filter(
			configuration => !configuration.header || configuration.header.type.is(header[configuration.header.name])
		)
		return (
			(await filtered.reduce<Promise<I | gracely.Error | undefined>>(
				async (result, configuration) =>
					(await result) == undefined || gracely.Error.is(await result)
						? await configuration.authenticate(
								configuration.header?.type.get(header[configuration.header.name]),
								context
							)
						: result,
				Promise.resolve(undefined)
			))
			?? (filtered.length
				? filtered.map(configuration => configuration.header?.type.flawed(header[configuration.header.name]))
				: configurations.map(configuration => configuration.header?.type.flawed(header[configuration.header.name]))
			).filter(isly.boolean(false).inverse().bind().is)
		)
	}
}
