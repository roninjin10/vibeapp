app Booking { title "Room reservations"; auth required; roles [host, viewer] }
auth Preview { tenant studio; role "host" }

model Slot { id: brand string; room: ref Room.name; date: string; time: choice [Morning, Afternoon, Evening]; status: states [Pending -> Confirmed -> Cancelled] }
endpoint GET "/slots" as listSlots requires role "host" () -> Slot[] ! Invalid @ 400 | Denied @ 403 { list }
endpoint POST "/slots" as createSlot requires role "host" (body: SlotInput) -> Slot ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }
endpoint PUT "/slots/:id" as editSlot requires role "host" (id: SlotId, body: SlotInput) -> Slot ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }
endpoint DELETE "/slots/:id" as removeSlot requires role "host" (id: SlotId) -> Slot ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }
endpoint PATCH "/slots/:id/confirmed" as toConfirmed requires role "host" (id: SlotId) -> Slot ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Pending -> Confirmed }
endpoint PATCH "/slots/:id/cancelled" as toCancelled requires role "host" (id: SlotId) -> Slot ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Confirmed -> Cancelled }
view Slots for Slot { list columns [room, date, time, status]; create fields [room, date, time]; actions [toConfirmed, toCancelled]; badges [Pending, Confirmed, Cancelled]; unique [room, date, time] }
seed { Slot [{"room":"Cedar","date":"2027-01-12","time":"Morning","status":"Pending"},{"room":"Birch","date":"2027-01-12","time":"Afternoon","status":"Confirmed"},{"room":"Aspen","date":"2027-01-13","time":"Evening","status":"Cancelled"},{"room":"Maple","date":"2027-01-14","time":"Morning","status":"Pending"},{"room":"Cedar","date":"2027-01-15","time":"Evening","status":"Confirmed"}] }

model Room { id: brand string; name: string; capacity: number }
endpoint GET "/rooms" as listRooms requires role "host" () -> Room[] ! Invalid @ 400 | Denied @ 403 { list }
endpoint POST "/rooms" as createRoom requires role "host" (body: RoomInput) -> Room ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }
endpoint PUT "/rooms/:id" as editRoom requires role "host" (id: RoomId, body: RoomInput) -> Room ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }
endpoint DELETE "/rooms/:id" as removeRoom requires role "host" (id: RoomId) -> Room ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }
view Rooms for Room { list columns [name, capacity]; create fields [name, capacity]; actions []; unique [name] }
seed { Room [{"name":"Cedar","capacity":8},{"name":"Birch","capacity":12},{"name":"Aspen","capacity":6},{"name":"Maple","capacity":4}] }
