import { http } from "cloudly-http"
import { gracely } from "gracely"
import { Router } from "../index"

describe("Router", () => {
	it("uses custom catch response", async () => {
		const router = new Router({ catch: error => ({ status: 418, body: { message: String(error) } }) })
		router.add("GET", "/test", async () => {
			throw new Error("caught")
		})
		const response = await router.handle(http.Request.create("https://example.com/test"), {})
		expect(response.status).toBe(418)
		expect(JSON.parse(String(await response.body))).toEqual({ message: "Error: caught" })
	})
	it("rejects unsupported methods", async () => {
		const router = new Router({ origin: [/^https:\/\/allowed\.example$/], allowHeaders: ["authorization"] })
		router.add("GET", "/test", async () => "ok")
		const response = await router.handle(
			http.Request.create({
				method: "POST",
				url: "https://allowed.example/test",
				header: { origin: "https://allowed.example" }
			}),
			{}
		)
		expect(response.status).toBe(405)
		expect(response.header.allow).toEqual(["GET"])
	})
	it("resolves origin with regex matching request url origin", async () => {
		const router = new Router({ origin: [/^https:\/\/service\.example$/] })
		router.add("GET", "/test", async () => "ok")

		expect(
			(
				await router.handle(
					http.Request.create({ url: "https://service.example/test", header: { origin: "https://client.example" } }),
					{}
				)
			).header.accessControlAllowOrigin
		).toBe("https://client.example")
	})
	it("allows exact origins and rejects others", async () => {
		const router = new Router({ origin: ["https://allowed.example"] })
		router.add("GET", "/test", async () => "ok")
		const allowed = await router.handle(
			http.Request.create({ url: "https://service.example/test", header: { origin: "https://allowed.example" } }),
			{}
		)
		const denied = await router.handle(
			http.Request.create({ url: "https://service.example/test", header: { origin: "https://denied.example" } }),
			{}
		)
		expect(allowed.header.accessControlAllowOrigin).toBe("https://allowed.example")
		expect(denied.header.accessControlAllowOrigin).toBeUndefined()
	})
	it("uses context factory for matched routes", async () => {
		const router = new Router<{ id: string }>({ catch: false })
		router.add("GET", "/test", async (request, context) => ({ id: context.id, path: request.url.pathname }))

		expect(
			await router.handle(http.Request.create("https://example.com/test"), request => ({ id: request.url.pathname }))
		).toMatchObject({ status: 200, body: '{"id":"/test","path":"/test"}' })
	})
	it("uses context factory for fallback handlers", async () => {
		const router = new Router<{ id: string }>({ catch: false })

		expect(
			await router.handle(
				http.Request.create("https://example.com/missing"),
				request => ({ id: request.url.pathname }),
				{ notFound: async (_request, context) => http.Response.create({ status: 404, body: context }) }
			)
		).toMatchObject({ status: 404, body: { id: "/missing" } })
	})
	it("create", () => {
		const router = new Router({ catch: false })
		router.add("GET", "/test", async (request: http.Request) => request.url.pathname)
		expect(router).toMatchObject({
			options: { origin: ["*"] },
			routes: [{ pattern: { pathname: "/test" }, methods: ["GET"] }]
		})
	})
	it("handle", async () => {
		const router = new Router({ catch: false })
		router.add("GET", "/test", async (request: http.Request) => request.url.pathname)
		expect(await router.handle(http.Request.create("https://example.com/test"), {})).toEqual({
			body: "/test",
			header: { contentType: "text/plain; charset=utf-8" },
			status: 200
		})
	})
	it("handle global request", async () => {
		const router = new Router({ catch: true })
		router.add("GET", "/test", async (request: http.Request) => ({ body: "body", status: 201 }))
		const headers = (
			await router.handle(
				new Request("https://example.com/test", { method: "GET", headers: { origin: "http://origin:42" } }),
				{}
			)
		).headers
		expect({
			"access-control-allow-origin": headers.get("access-control-allow-origin"),
			"content-type": headers.get("content-type")
		}).toEqual({ "access-control-allow-origin": "http://origin:42", "content-type": "text/plain; charset=utf-8" })
	})
	it("handle exception", async () => {
		const router = new Router({ catch: true })
		router.add("GET", "/test", async (request: http.Request) => {
			throw new Error("error on line 42!")
		})
		const headers = (
			await router.handle(
				new Request("https://example.com/test", { method: "GET", headers: { origin: "http://origin:42" } }),
				{}
			)
		).headers
		expect({
			"access-control-allow-origin": headers.get("access-control-allow-origin"),
			"content-type": headers.get("content-type")
		}).toEqual({ "access-control-allow-origin": "http://origin:42", "content-type": "application/json; charset=utf-8" })
	})
	it("handle exception with undefined description", async () => {
		const router = new Router({ catch: true })
		router.add("GET", "/test", async () => {
			throw null
		})

		expect(
			await (
				await router.handle(
					new Request("https://example.com/test", { method: "GET", headers: { origin: "http://origin:42" } }),
					{}
				)
			).json()
		).toMatchObject({ status: 500 })
	})

	it("handle options", async () => {
		const router = new Router({ catch: false })
		router.add("GET", "/test", async (request: http.Request) => request.url.pathname)
		expect(
			await router.handle(
				http.Request.create({
					method: "OPTIONS",
					url: "https://example.com/test",
					header: { origin: "http://origin:42" }
				}),
				{}
			)
		).toEqual({
			body: undefined,
			header: {
				accessControlAllowHeaders: ["Content-Type", "Authorization"],
				accessControlAllowMethods: ["GET"],
				accessControlAllowOrigin: "http://origin:42",
				contentType: undefined
			},
			status: 204
		})
	})
	it("alternate prefix", async () => {
		const router = new Router({ alternatePrefix: ["/api"], catch: false })
		router.add("GET", "/test", async (request: http.Request) => request.url.pathname)
		expect(await router.handle(http.Request.create("https://example.com/api/test"), {})).toEqual({
			status: 200,
			header: { contentType: "text/plain; charset=utf-8" },
			body: "/api/test"
		})
	})
	it("custom allow headers on options", async () => {
		const router = new Router({ allowHeaders: ["contentType", "authorization", "xAuthToken"], catch: false })
		router.add("POST", "/test", async (request: http.Request) => request.url.pathname)
		expect(
			await router.handle(
				http.Request.create({
					method: "OPTIONS",
					url: "https://example.com/test",
					header: { origin: "http://origin:42" }
				}),
				{}
			)
		).toEqual({
			status: 204,
			header: {
				accessControlAllowMethods: ["POST"],
				accessControlAllowOrigin: "http://origin:42",
				accessControlAllowHeaders: ["Content-Type", "Authorization", "X-Auth-Token"]
			}
		})
	})
	it("fallback", async () => {
		const router = new Router({ allowHeaders: ["contentType", "authorization", "xAuthToken"], catch: false })
		router.add("POST", "/test", async (request: http.Request) => request.url.pathname)
		const notFound: Router.Fallback = {
			notFound: async (request: http.Request, context) =>
				http.Response.create(
					{
						status: 404,
						body: {
							error: `No endpoint found with url "${request.url}"`,
							description: `Please use url "${request.url.origin}/test" and method "POST"`
						}
					},
					"application/json; charset=utf-8"
				)
		}
		expect(
			await router.handle(http.Request.create({ method: "OPTIONS", url: "https://example.com/notFound" }), {}, notFound)
		).toEqual({
			body: {
				description: 'Please use url "https://example.com/test" and method "POST"',
				error: 'No endpoint found with url "https://example.com/notFound"'
			},
			header: { accessControlAllowOrigin: undefined, contentType: "application/json; charset=utf-8" },
			status: 404
		})
	})
	it.each([
		{
			name: "caught error",
			handler: async () => {
				throw new Error("Test Error")
			},
			expected: { description: "Error: Test Error", error: "exception", status: 500, type: "unknown error" }
		},
		{ name: "working endpoint", handler: async () => ({ test: "test" }), expected: { test: "test" } }
	])("POST /test $name", async ({ handler, expected }) => {
		const router = new Router({ allowHeaders: ["contentType", "authorization", "xAuthToken"], catch: true })
		router.add("POST", "/test", handler)
		expect(
			await (
				await router.handle(new Request("https://example.com/test", { method: "POST", body: JSON.stringify({}) }), {})
			).json()
		).toEqual(expected)
	})
	it("empty body", async () => {
		const router = new Router({
			catch: true,
			alternatePrefix: [],
			allowHeaders: ["contentType", "authorization", "organization", "account", "realm", "cursor", "limit"]
		})
		router.add("GET", "/test", async (request: http.Request) => undefined)
		expect(await (await router.handle(new Request("https://example.com/test", { method: "GET" }), {})).text()).toEqual(
			""
		)
	})
})
