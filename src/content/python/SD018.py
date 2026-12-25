#@ seq calls; actors=phone|server|laptop; title=Requests and responses
#@ map orders; title=Orders stored on the server
#$ clear roles, many clients ; the server cannot speak first
PRICES = {"course": 499, "book": 120}

def server(request):
    item = request["item"]
    if item not in PRICES:  #: The server does not know "{item}": answer 404 || The server knows "{item}"
        return {"status": 404, "text": "unknown item"}
    price = PRICES[item]
    if request.get("price", price) != price:  #: The client claims {request["price"]}. The server uses its own price: {price} || The price is looked up on the server: {price}
        pass
    number = len(orders) + 1
    orders[number] = f"{item} {price}"
    return {"status": 201, "text": f"order {number}: {price}"}

calls, orders = [], {}
for client, request in [("phone", {"item": "course"}), ("laptop", {"item": "course", "price": 1}), ("phone", {"item": "pizza"})]:
    calls.append((client, "server", f"order {request['item']}"))  #: The {client} asks. The server never starts a conversation
    response = server(request)
    calls.append(("server", client, f"{response['status']} {response['text']}", None if response["status"] < 400 else "bad"))  #: Exactly one response: {response["status"]}
    print(client, response)
