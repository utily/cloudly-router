import { Router } from "../index"
import { Schedule } from "../Schedule"

const cron = "5 * * * *"

const scheduledTimeFirst = new Date().setUTCHours(14)
const scheduledTimeSecond = new Date().setUTCHours(3)
const scheduledTimeBoth = new Date().setUTCHours(5)

const events = [
	{ name: "first", scheduledTime: scheduledTimeFirst, cron, expect: { firstCalls: 1, secondCalls: 0 } },
	{ name: "second", scheduledTime: scheduledTimeSecond, cron, expect: { firstCalls: 0, secondCalls: 1 } },
	{ name: "third", scheduledTime: scheduledTimeBoth, cron, expect: { firstCalls: 1, secondCalls: 1 } },
	{ name: "fourth", scheduledTime: new Date().setUTCHours(2), cron, expect: { firstCalls: 0, secondCalls: 0 } },
	{ name: "fifth", scheduledTime: scheduledTimeFirst, cron: "* * * * *" }
]

describe("scheduled", () => {
	it("checks timetable intervals and exact values", async () => {
		const router = new Router()
		const handler = vitest.fn(async () => undefined)
		router.schedule.add(["* * * * *"], { days: [3], hours: [[13, 15]], minutes: [30] }, handler)
		await router.schedule.handle({ cron: "* * * * *", scheduledTime: new Date("2026-12-16T14:30:45Z").getTime() }, {})
		expect(handler).toHaveBeenCalledTimes(1)
	})
	it("exports timetable checker", () => {
		expect(Schedule.Timetable.check({ hours: [14], minutes: [30] }, new Date("2026-12-16T14:30:45Z"))).toBe(true)
	})
	it.each(events)("$name event", async event => {
		const router = new Router()
		const firstHandler = vitest.fn(async () => undefined)
		const secondHandler = vitest.fn(async () => undefined)
		router.schedule.add([cron], { hours: [14, [4, 6]] }, firstHandler)
		router.schedule.add([cron], { hours: [3, 5] }, secondHandler)
		await router.schedule.handle(event, {})
		expect(firstHandler).toBeCalledTimes(event.expect?.firstCalls ?? 0)
		expect(secondHandler).toBeCalledTimes(event.expect?.secondCalls ?? 0)
	})
})
