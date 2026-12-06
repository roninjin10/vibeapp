app Helpdesk { title "Support inbox"; auth required; roles [agent, viewer] }
auth Preview { tenant studio; role "agent" }

model Ticket { id: brand string; subject: string; priority: choice [High, Normal, Low]; sla: choice [Healthy, Due, Breached]; status: states [Open -> Triaged -> Resolved] }
endpoint GET "/tickets" as listTickets requires role "agent" () -> Ticket[] ! Invalid @ 400 | Denied @ 403 { list }
endpoint POST "/tickets" as createTicket requires role "agent" (body: TicketInput) -> Ticket ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }
endpoint PUT "/tickets/:id" as editTicket requires role "agent" (id: TicketId, body: TicketInput) -> Ticket ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }
endpoint DELETE "/tickets/:id" as removeTicket requires role "agent" (id: TicketId) -> Ticket ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }
endpoint PATCH "/tickets/:id/triaged" as toTriaged requires role "agent" (id: TicketId) -> Ticket ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Open -> Triaged }
endpoint PATCH "/tickets/:id/resolved" as toResolved requires role "agent" (id: TicketId) -> Ticket ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Triaged -> Resolved }
view Tickets for Ticket { list columns [subject, priority, sla, status]; create fields [subject, priority, sla]; actions [toTriaged, toResolved]; badges [Open, Triaged, Resolved]; unique [subject] }
seed { Ticket [{"subject":"Invoice PDF unavailable","priority":"High","sla":"Due","status":"Open"},{"subject":"Invite link expired","priority":"Normal","sla":"Healthy","status":"Triaged"},{"subject":"Export timezone offset","priority":"Low","sla":"Healthy","status":"Resolved"},{"subject":"Duplicate card charge","priority":"High","sla":"Breached","status":"Open"},{"subject":"Add a workspace admin","priority":"Normal","sla":"Healthy","status":"Triaged"},{"subject":"Change billing address","priority":"Low","sla":"Healthy","status":"Resolved"}] }

model Reply { id: brand string; ticket: ref Ticket.subject; message: string }
endpoint GET "/replies" as listReplies requires role "agent" () -> Reply[] ! Invalid @ 400 | Denied @ 403 { list }
endpoint POST "/replies" as createReply requires role "agent" (body: ReplyInput) -> Reply ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }
endpoint PUT "/replies/:id" as editReply requires role "agent" (id: ReplyId, body: ReplyInput) -> Reply ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }
endpoint DELETE "/replies/:id" as removeReply requires role "agent" (id: ReplyId) -> Reply ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }
view Replies for Reply { list columns [ticket, message]; create fields [ticket, message]; actions [] }
seed { Reply [{"ticket":"Invite link expired","message":"A fresh invite is on its way."}] }
