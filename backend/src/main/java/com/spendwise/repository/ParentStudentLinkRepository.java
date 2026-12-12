package com.spendwise.repository;

import com.spendwise.entity.ParentStudentLink;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ParentStudentLinkRepository extends JpaRepository<ParentStudentLink, Long> {
    List<ParentStudentLink> findByParentUserId(Long parentUserId);
    List<ParentStudentLink> findByStudentUserId(Long studentUserId);
    Optional<ParentStudentLink> findByParentUserIdAndStudentUserId(Long parentUserId, Long studentUserId);
}
