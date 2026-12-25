#@ table wide; cols=student|course|teacher|teacher email; at=touched; title=One wide table
#@ table courses; cols=id|course|teacher_id; title=courses
#@ table teachers; cols=id|name|email; at=fixed; title=teachers
#@ table enrolments; cols=student|course_id; title=enrolments
#$ no contradictions ; reading needs joins
wide = [["Ana", "ML", "Dr. Rao", "rao@old.edu"], ["Ben", "ML", "Dr. Rao", "rao@old.edu"], ["Ana", "SQL", "Dr. Lee", "lee@uni.edu"], ["Cem", "ML", "Dr. Rao", "rao@old.edu"]]
touched, fixed = [], None
for i in (0, 1):
    wide[i][3] = "rao@new.edu"
    touched.append(i)  #: Dr. Rao has a new email. Change row {i}
emails = {row[3] for row in wide if row[2] == "Dr. Rao"}  #: Row 3 was forgotten. Now Dr. Rao has {len(emails)} different emails

teachers, courses, enrolments = {}, {}, []
touched = []
for student, course, teacher, email in wide:
    if teacher not in teachers:
        teachers[teacher] = [len(teachers) + 1, teacher, email]  #: {teacher} is stored once, with the key {len(teachers)}
    if course not in courses:
        courses[course] = [len(courses) + 1, course, teachers[teacher][0]]  #: The course {course} points to teacher {teachers[teacher][0]}
    enrolments.append((student, courses[course][0]))
teachers, courses = list(teachers.values()), list(courses.values())
teachers[0][2] = "rao@uni.edu"
fixed = 0  #: Now one change in one row is enough, and nobody can see an old email

def enroll(student, course_id):
    if course_id not in [c[0] for c in courses]:  #: Foreign key check: there is no course {course_id}, so the row is refused || The course {course_id} exists
        return "refused: no such course"
    if (student, course_id) in enrolments:  #: Unique check: {student} is already in course {course_id} || {student} is not in course {course_id} yet
        return "refused: already enrolled"
    enrolments.append((student, course_id))
    return "ok"

for pair in [("Ben", 2), ("Ben", 2), ("Ana", 9)]:
    print(pair, enroll(*pair))
print("different emails before:", len(emails), " rows to change after normalizing: 1")
