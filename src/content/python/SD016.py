#@ system client>API>service>repository>database; badge=badge; title=Layers of one program
#@ table replies; cols=request|status|answer; at=-1; title=Answers
#$ simple to run and to test ; everything is released together
class Repository:
    def __init__(self):
        self.rows = {}
    def students(self, course):
        return self.rows.get(course, [])  #: The repository reads the data. It knows no rules @service>repository>database
    def add(self, course, student):
        self.rows.setdefault(course, []).append(student)  #: The repository saves {student} @service>repository>database

class Service:
    LIMIT = 2
    def __init__(self, repository):
        self.repository = repository
    def enroll(self, course, student):
        if len(self.repository.students(course)) >= self.LIMIT:  #: Rule in the service: {course} is full @service! || Rule in the service: there is a free place @service+
            return False
        self.repository.add(course, student)
        return True

def api(body):
    if not body.get("student"):  #: The API refuses a request without a student @client>API! || The API checks the format of the request @client>API
        return 400, "student is missing"
    ok = service.enroll(body["course"], body["student"])
    return (201, "enrolled") if ok else (409, "course is full")  #: The API turns the result into HTTP: {_} @API>client

service, replies, badge = Service(Repository()), [], {"service": "at most 2"}
for body in [{"course": "ML", "student": "Ana"}, {"course": "ML"}, {"course": "ML", "student": "Ben"}, {"course": "ML", "student": "Cem"}]:
    status, answer = api(body)
    replies.append((body.get("student", "-"), status, answer))
for row in replies:
    print(row)
