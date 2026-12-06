app CRM { title "Sales pipeline"; auth required; roles [seller, viewer] }
auth Preview { tenant studio; role "seller" }

model Deal { id: brand string; company: string; owner: string; amount: number; status: states [Lead -> Qualified -> Won] }
endpoint GET "/deals" as listDeals requires role "seller" () -> Deal[] ! Invalid @ 400 | Denied @ 403 { list }
endpoint POST "/deals" as createDeal requires role "seller" (body: DealInput) -> Deal ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }
endpoint PUT "/deals/:id" as editDeal requires role "seller" (id: DealId, body: DealInput) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }
endpoint DELETE "/deals/:id" as removeDeal requires role "seller" (id: DealId) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }
endpoint PATCH "/deals/:id/qualified" as toQualified requires role "seller" (id: DealId) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Lead -> Qualified }
endpoint PATCH "/deals/:id/won" as toWon requires role "seller" (id: DealId) -> Deal ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { move Qualified -> Won }
view Deals for Deal { list columns [company, owner, amount, status]; create fields [company, owner, amount]; actions [toQualified, toWon]; badges [Lead, Qualified, Won] }
seed { Deal [{"company":"Linear","owner":"Mina Chen","amount":24500,"status":"Lead"},{"company":"Arcade","owner":"Theo Park","amount":18000,"status":"Qualified"},{"company":"Vercel","owner":"Ava Stone","amount":64000,"status":"Won"},{"company":"Raycast","owner":"Theo Park","amount":37500,"status":"Lead"},{"company":"Figma","owner":"Mina Chen","amount":52000,"status":"Qualified"},{"company":"Mercury","owner":"Ava Stone","amount":28500,"status":"Won"},{"company":"Loom","owner":"Theo Park","amount":12000,"status":"Lead"}] }

model Contact { id: brand string; name: string; company: string; email: string }
endpoint GET "/contacts" as listContacts requires role "seller" () -> Contact[] ! Invalid @ 400 | Denied @ 403 { list }
endpoint POST "/contacts" as createContact requires role "seller" (body: ContactInput) -> Contact ! Invalid @ 400 | Denied @ 403 | Conflict @ 409 { create }
endpoint PUT "/contacts/:id" as editContact requires role "seller" (id: ContactId, body: ContactInput) -> Contact ! Invalid @ 400 | Denied @ 403 | Missing @ 404 | Conflict @ 409 { edit }
endpoint DELETE "/contacts/:id" as removeContact requires role "seller" (id: ContactId) -> Contact ! Invalid @ 400 | Denied @ 403 | Missing @ 404 { remove }
view Contacts for Contact { list columns [name, company, email]; create fields [name, company, email]; actions [] }
seed { Contact [{"name":"Mina Chen","company":"Linear","email":"mina@example.com"},{"name":"Theo Park","company":"Arcade","email":"theo@example.com"}] }
